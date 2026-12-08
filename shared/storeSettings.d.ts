export type SettingsSection = 'settings'|'homepage'|'shipping'|'payments'
export type SettingsRevision = {site:string;public:Record<string,string|null>}
export interface SettingsContentContext {settings:Record<string,unknown>;homepage:Record<string,unknown>;activeProjections:Record<string,boolean|null>}
export interface ValidationResult {ok:boolean;errors:Record<string,string>}
export const projectionKeys:readonly string[]
export const settingProjection:Readonly<Record<string,readonly [string,string]>>
export const homepageDefaults:Readonly<Record<string,string>>
export const footerDefault:string
export const readonlySettings:Readonly<Record<string,string>>
export const fieldRules:Readonly<Record<string,{section:string;kind:string;max?:number;lines?:number}>>
export function isRecord(v:unknown):v is Record<string,unknown>
export function isSettingsRevision(v:unknown):v is SettingsRevision
export function sameRevision(a:unknown,b:unknown):boolean
export function acknowledgesOnlyPatch(section:string,patch:unknown,before:unknown,after:unknown):boolean
export function safeSettingsUrl(value:unknown,kind?:string):boolean
export function validateSettingsPatch(section:string,patch:unknown):ValidationResult
export function contentContext(rows?:Array<{key:string;value:unknown;active?:boolean}>):SettingsContentContext
export function isContentContext(value:unknown):value is SettingsContentContext
export function applyContentPatch(context:SettingsContentContext,section:string,patch:Record<string,unknown>):SettingsContentContext
export function effectiveHomepage(raw?:Record<string,unknown>):Record<string,string>
export function validateEffectiveContent(section:string,patch:unknown,context:SettingsContentContext):ValidationResult
