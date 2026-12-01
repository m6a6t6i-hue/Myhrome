"use strict";
// Only the actual Google account origin; never a suffix match or a lookalike.
function isGoogleSignIn(value){try{return new URL(value).origin==="https://accounts.google.com";}catch{return false;}}
module.exports={isGoogleSignIn};
