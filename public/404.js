// An address that does not exist opens the start page, in the language the address begins with (/fr/… → /fr/).
// The part after # stays, so a photo's address with a wrong path still opens it.
const lang = /^\/(en|fr|it|es)(?=\/|$)/.exec(location.pathname)
const nearest = (lang ? lang[0] : '') + '/'
// Offline, a language's page may be missing itself: the main page is always stored.
location.replace((nearest === location.pathname ? '/' : nearest) + location.hash)
