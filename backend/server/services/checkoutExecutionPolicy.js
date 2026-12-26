const policies=new WeakSet()

// Trusted server construction only; request data and frontend flags are never inputs.
export function checkoutExecutionPolicy({environment='production',orderingEnabled=false,allowNonProductionOrders=false}={}) {
 const enabled=['production','test','development'].includes(environment)
  && (orderingEnabled===true || (environment!=='production'&&allowNonProductionOrders===true))
 const policy=Object.freeze({orderingEnabled:enabled})
 policies.add(policy)
 return policy
}

// Read once during startup, before constructing database clients or workers.
export function checkoutPolicyFromEnvironment(env={}) {
 const value=env.CHECKOUT_ORDERING_ENABLED
 if(value!==undefined&&value!=='false'&&value!=='true')throw new TypeError('CHECKOUT_ORDERING_ENABLED must be true or false.')
 return checkoutExecutionPolicy({environment:env.NODE_ENV??'production',orderingEnabled:value==='true'})
}

export function resolveCheckoutExecutionPolicy(policy,options={}) {
 if(policy===undefined)return checkoutExecutionPolicy(options)
 if(!policies.has(policy))throw new TypeError('Invalid checkout execution policy.')
 // Explicit denial always wins over any legacy non-production fixture opt-in.
 return policy
}
