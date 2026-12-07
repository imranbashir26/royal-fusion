import {useLayoutEffect,useMemo} from 'react'
import {useLocation} from 'react-router-dom'
import {useStorefront} from '../../storefront/StorefrontProvider'
import {resolveStorefrontSeo,resolveSanityRouteMetadata,resolveRouteMetadata} from '../../services/storefrontSeo'
import {usePublicBlogIntegration} from '../../blog/PublicBlogProvider'
import {usePackMetadata} from '../../services/RouteMetadataProvider'
import {applyRouteMetadata} from '../../services/metadataHead'
import {applyRouteStructuredData,createStructuredData} from '../../services/structuredData'
import logo from '../../assets/brand/logo.png'

/** Mounted above public AND Admin routes, so navigation cannot retain public tags. */
export function SeoManager(){
  const location=useLocation(),{seo,products,categories,collections,blogs,settings,reviews,isLoading,catalogError}=useStorefront()
  const integration=usePublicBlogIntegration(),pack=usePackMetadata()
  const metadata=useMemo(()=>integration.enabled&&/^\/blogs(?:\/|$)/.test(location.pathname)
    ?integration.client?resolveSanityRouteMetadata(location.pathname,integration.metadata,integration.client.configuration,location.search)
      :resolveRouteMetadata({path:location.pathname,search:location.search})
    :resolveStorefrontSeo(location.pathname,location.search,{seo,products,categories,collections,blogs},undefined,
      {catalogState:catalogError?'unavailable':isLoading?'loading':'ready',pack}),
    [location.pathname,location.search,seo,products,categories,collections,blogs,isLoading,catalogError,pack,integration])
  const structuredData=useMemo(()=>createStructuredData({path:location.pathname,metadata,settings,products,approvedReviews:reviews,
    publicDataReady:!isLoading&&!catalogError,pack,bundledLogo:logo,
    article:integration.enabled?integration.metadata:undefined,blogConfiguration:integration.client?.configuration}),
    [location.pathname,metadata,settings,products,reviews,isLoading,catalogError,pack,integration])
  useLayoutEffect(()=>{applyRouteMetadata(document,metadata);applyRouteStructuredData(document,structuredData)},[metadata,structuredData])
  useLayoutEffect(()=>()=>{applyRouteMetadata(document,resolveRouteMetadata({path:'/admin'}));applyRouteStructuredData(document,null)},[])
  return null
}
