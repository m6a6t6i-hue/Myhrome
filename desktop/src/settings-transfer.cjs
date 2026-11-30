"use strict";
const KIND="settings-transfer-v1",ENGINES=["Google","DuckDuckGo","Bing","Startpage","Brave Search","Ecosia"],THEMES=["system","light","dark"];
function validate(data){if(!data||typeof data!=="object"||Array.isArray(data)||Object.keys(data).length!==3||!THEMES.includes(data.theme)||!ENGINES.includes(data.engine)||typeof data.lowMotion!=="boolean")throw Error("Invalid settings");return {theme:data.theme,engine:data.engine,lowMotion:data.lowMotion};}
function payload(store,engines){return validate({theme:store.theme,engine:engines[store.engine]?.[0],lowMotion:store.lowMotion});}
function apply(data,engines){const p=validate(data),engine=engines.findIndex(e=>e[0]===p.engine);if(engine<0)throw Error("Unknown engine");return {theme:p.theme,engine,lowMotion:p.lowMotion};}
function select(data,engines,choice){const p=apply(data,engines);switch(choice){case 1:return p;case 2:return {theme:p.theme};case 3:return {engine:p.engine};case 4:return {lowMotion:p.lowMotion};default:throw Error("Invalid selection");}}
module.exports={KIND,validate,payload,apply,select};
