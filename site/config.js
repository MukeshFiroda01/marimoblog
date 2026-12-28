(() => {
  "use strict";
  const productionApi = "https://marimoblog-api.mukeshfiroda24.workers.dev";
  const stagingApi = "https://marimoblog-api-staging.mukeshfiroda24.workers.dev";
  const environmentKey = "marimoblog-api-environment";
  let environment = "production";
  // Staging is opt-in per browser tab. Never infer it from host or referrer.
  try {
    const requested = new URLSearchParams(window.location.search).get("mb_env");
    if (requested === "staging") window.sessionStorage.setItem(environmentKey, "staging");
    else if (requested === "production") window.sessionStorage.removeItem(environmentKey);
    if (window.sessionStorage.getItem(environmentKey) === "staging") environment = "staging";
  } catch {
    // Storage may be disabled; fail closed to production rather than guessing.
  }
  window.NX_API = environment === "staging" ? stagingApi : productionApi;
  window.NX_API_ENV = environment;
})();
