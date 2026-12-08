/* eslint-disable react/only-export-components */
import {createContext,useCallback,useContext,useEffect,useMemo,useState,type ReactNode} from 'react'
import {useLocation} from 'react-router-dom'
import type {PackMetadataState} from '../../../shared/metadataPolicy.js'
const Context=createContext<{snapshot:PackMetadataState;publish:(path:string,state:PackMetadataState)=>void}>({snapshot:{state:'loading'},publish:()=>{}})
/** Carries results of the existing pack request only. Never issues another fetch. */
export function RouteMetadataProvider({children}:{children:ReactNode}){
  const location=useLocation()
  const [snapshot,setSnapshot]=useState<{key:string;value:PackMetadataState}>({key:location.key,value:{state:'loading'}})
  if(snapshot.key!==location.key)setSnapshot({key:location.key,value:{state:'loading'}})
  const publish=useCallback((path:string,value:PackMetadataState)=>{
    if(path!==location.pathname)return
    setSnapshot(previous=>previous.key===location.key?{key:location.key,value}:previous)
  },[location.key,location.pathname])
  const value=useMemo(()=>({snapshot:snapshot.key===location.key?snapshot.value:{state:'loading'} as PackMetadataState,publish}),[snapshot,location.key,publish])
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export const usePackMetadata=()=>useContext(Context).snapshot
export function usePublishPackMetadata(path:string,state:PackMetadataState){
  const {publish}=useContext(Context)
  useEffect(()=>{publish(path,state)},[path,state,publish])
}
