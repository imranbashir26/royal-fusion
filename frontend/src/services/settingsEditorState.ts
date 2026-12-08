import { acknowledgesOnlyPatch, contentContext, fieldRules, isContentContext, isSettingsRevision, sameRevision, validateEffectiveContent } from '../../../shared/storeSettings.js'
import type { SettingsRevision } from '../../../shared/storeSettings.js'
import type { AdminSettingsData, AdminSettingsMutation, SettingsSection } from './adminSettingsApi'
import { displaySetting, tabFields, tabSection, type SettingsTab } from './settingsWorkspace.ts'

type EditableSection = 'settings'|'homepage'
type RecordData = Record<string, unknown>
interface EditorState {
  data: AdminSettingsData | null
  settings: RecordData
  homepage: RecordData
  shipping: RecordData
  paymentsJson: string
  dirty: Record<EditableSection, RecordData>
  paymentsDirty: boolean
  saving: boolean
  requiresReload: boolean
  error: string
  status: string
}
type Update = (section: SettingsSection, patch: RecordData|AdminSettingsData['payments'], revision: SettingsRevision) => Promise<AdminSettingsMutation>
const copy = <T,>(v: T): T => structuredClone(v)
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function createSettingsEditor(onAccessDenied: () => void = () => {}) {
  let active=true, generation=0
  let state: EditorState = { data:null,settings:{},homepage:{},shipping:{},paymentsJson:'[]',dirty:{settings:{},homepage:{}},
    paymentsDirty:false,saving:false,requiresReload:false,error:'',status:'' }
  const listeners = new Set<() => void>()
  const notify = (patch: Partial<EditorState>) => { state={...state,...patch}; listeners.forEach(fn=>fn()) }
  const hasChanges = () => state.paymentsDirty || Object.values(state.dirty).some(v=>Object.keys(v).length>0)
  const canWrite = () => !!state.data?.writeAccess?.enabled && isSettingsRevision(state.data.revision) && !state.requiresReload
  const tabPatch = (tab: SettingsTab) => Object.fromEntries(Object.entries(state.dirty[tab === 'homepage' ? 'homepage' : 'settings']).filter(([key]) => tabFields(tab).includes(key)))
  const hasTabChanges = (tab: SettingsTab) => tab === 'payments' ? state.paymentsDirty : Object.keys(tabPatch(tab)).length > 0
  const accessDenied = (cause: unknown) => !!cause && typeof cause==='object' && (
    'status' in cause && [401,403].includes(Number(cause.status))
    || 'code' in cause && ['AUTH_REQUIRED','SESSION_EXPIRED','SESSION_REVOKED','PERMISSION_DENIED','SETTINGS_WRITE_DENIED'].includes(String(cause.code)))
  const deny = () => {
    notify({data:null,settings:{},homepage:{},shipping:{},paymentsJson:'[]',dirty:{settings:{},homepage:{}},paymentsDirty:false,
      requiresReload:true,error:'Your settings access changed. Sign in again or check your permissions.'})
    onAccessDenied()
  }
  return {
    getSnapshot: () => state,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } },
    hasChanges, canWrite, tabPatch, hasTabChanges,
    discardTab(tab: SettingsTab) {
      if(state.saving || !state.data)return
      if(tab==='payments'){notify({paymentsJson:JSON.stringify(state.data.payments,null,2),paymentsDirty:false,error:'',status:'Payment draft discarded.'});return}
      const section=tab==='homepage'?'homepage':'settings', values=copy(state[section]), dirty={...state.dirty[section]}
      for(const field of tabFields(tab)){
        delete dirty[field]
        if(Object.hasOwn(state.data[section],field))values[field]=copy(state.data[section][field]);else delete values[field]
      }
      notify({[section]:values,dirty:{...state.dirty,[section]:dirty},error:'',status:'Tab draft discarded. Other drafts are retained.'})
    },
    setActive(value: boolean) { active=value;generation++ },
    resetForReload() {
      if(state.saving)return
      notify({data:null,settings:{},homepage:{},shipping:{},paymentsJson:'[]',dirty:{settings:{},homepage:{}},paymentsDirty:false,requiresReload:false,error:'',status:''})
    },
    acceptSnapshot(data: AdminSettingsData) {
      // Background/session refresh cannot rebase a draft or an unresolved save.
      if (state.saving || hasChanges() || state.requiresReload) return false
      if (data.writeAccess?.enabled && (!isSettingsRevision(data.revision)||!isContentContext(data.validationContext))) {
        notify({error:'Settings returned an invalid revision.',requiresReload:true});return false
      }
      const next=copy(data)
      if(!next.writeAccess?.enabled){
        next.revision=null;next.writeAccess={enabled:false,code:'RELEASE_014_UNAVAILABLE'}
        next.validationContext=isContentContext(next.validationContext)?next.validationContext:contentContext()
      }
      notify({data:next,settings:copy(next.settings),homepage:copy(next.homepage),shipping:copy(next.shipping),
        paymentsJson:JSON.stringify(next.payments,null,2),dirty:{settings:{},homepage:{}},paymentsDirty:false,error:'',status:''})
      return true
    },
    change(section: EditableSection, field: string, value: unknown) {
      if (!canWrite() || state.saving || fieldRules[field]?.section !== section) return
      const dirty={...state.dirty,[section]:{...state.dirty[section]}}
      const baseline=state.data![section]
      const original=Object.hasOwn(baseline,field)?baseline[field]:typeof value==='boolean'?false:''
      if(equal(value,original) || typeof value==='string' && value===displaySetting(section,field,baseline))delete dirty[section][field]
      else dirty[section][field]=value
      notify({[section]:{...state[section],[field]:value},dirty,status:'',error:''})
    },
    changePayments(value: string) {
      if (!canWrite() || state.saving) return
      let paymentsDirty=true
      try { paymentsDirty=!equal(JSON.parse(value),state.data!.payments) } catch { /* Keep invalid input for correction. */ }
      notify({paymentsJson:value,paymentsDirty,status:'',error:''})
    },
    loadFailed(cause: unknown) { if(accessDenied(cause))deny();else notify({error:cause instanceof Error?cause.message:'Unable to load settings.'}) },
    async save(update: Update, tab?: SettingsTab, qualify?: () => Promise<{ok:boolean;errors:Record<string,string>}>) {
      if (state.saving || !active) return
      if (!canWrite()) { notify({error:'Settings are read-only. Reload after Release 014 is available.'});return }
      if (tab ? !hasTabChanges(tab) : !hasChanges()) { notify({status:'No changes to save.'});return }
      const tasks: Array<{section: SettingsSection;patch:RecordData|AdminSettingsData['payments']}> = []
      for(const section of ['settings','homepage'] as const){
        const patch=tab ? tabSection(tab)===section ? tabPatch(tab) : {} : state.dirty[section]
        if(Object.keys(patch).length)tasks.push({section,patch:copy(patch)})
      }
      if(state.paymentsDirty && (!tab || tab==='payments')){
        try{tasks.push({section:'payments',patch:JSON.parse(state.paymentsJson)})}
        catch{notify({error:'Payment methods must be valid JSON.'});return}
      }
      // Validate every pending section before starting independent transactions.
      for(const task of tasks){
        const valid=validateEffectiveContent(task.section,task.patch,state.data!.validationContext)
        if(!valid.ok){notify({error:Object.values(valid.errors).join(' ')});return}
      }
      notify({saving:true,error:'',status:''})
      const operation=generation
      const completed: string[]=[]
      try{
        // Browser geometry is an additional client gate, not server enforcement.
        // Lock the draft before awaiting fonts/measurement; do not start a write
        // if qualification fails or the mounted administrator identity changed.
        if(qualify){
          let result
          try { result=await qualify() } catch { result={ok:false,errors:{preview:'Preview validation could not be completed.'}} }
          if(!result.ok){notify({error:Object.values(result.errors).join(' ')});return}
        }
        for(const task of tasks){
          if(!active||operation!==generation)throw new Error('The administrator session changed. Remaining saves were stopped.')
          const sentRevision=copy(state.data!.revision!)
          const result=await update(task.section,task.patch,sentRevision)
          if(!active||operation!==generation)throw new Error('The administrator session changed. Reload before continuing.')
          if(result.contractVersion!==14||result.section!==task.section||!isSettingsRevision(result.revision)
            ||!isContentContext(result.validationContext)||typeof result.requestId!=='string'
            ||!acknowledgesOnlyPatch(task.section,task.patch,sentRevision,result.revision)
            ||typeof result.changed!=='boolean'||result.changed&&(!result.auditId||result.revision.site===sentRevision.site)
            ||!result.changed&&!sameRevision(result.revision,sentRevision))throw new Error('The save response could not be confirmed. Reload before retrying.')
          const next=copy(state.data!)
          if(task.section==='payments')next.payments=copy(task.patch as AdminSettingsData['payments'])
          else Object.assign(next[task.section as EditableSection],task.patch)
          next.revision=copy(result.revision);next.validationContext=copy(result.validationContext)
          completed.push(task.section)
          const remaining=task.section==='payments'?state.dirty:{...state.dirty,[task.section]:Object.fromEntries(Object.entries(state.dirty[task.section as EditableSection]).filter(([key])=>!Object.hasOwn(task.patch,key)))}
          notify({data:next,dirty:remaining,
            paymentsDirty:task.section==='payments'?false:state.paymentsDirty})
        }
        notify({status:`Saved: ${completed.join(', ')}.`})
      }catch(cause){
        if(accessDenied(cause)){deny();return}
        const code=typeof cause==='object'&&cause!==null&&'code' in cause?String(cause.code):''
        // Any failed save may have an ambiguous outcome. Do not refresh/retry or
        // promote a token implicitly; require explicit review while retaining edits.
        notify({error:`${completed.length?`Saved ${completed.join(', ')}. Remaining sections were not confirmed. `:''}${cause instanceof Error?cause.message:'Settings save failed.'} Unsaved edits are retained.`,
          requiresReload:code!=='INVALID_SETTINGS_REQUEST',status:completed.length?`Partially completed: ${completed.join(', ')}.`:''})
      }finally{notify({saving:false})}
    },
  }
}
