'use strict';
const palettes={
  "aurora": {
    "name": "Aurora",
    "dark": [
      "#111b29",
      "#1a2c39",
      "#152531",
      "#223e49",
      "#ecf9f8",
      "#afc9ce",
      "#83e8cf",
      "#0d302b",
      "#304c58",
      "#8066e9",
      "#42d6ac"
    ],
    "light": [
      "#f2faf8",
      "#d9eee9",
      "#eaf6f3",
      "#d4e9e3",
      "#173e3c",
      "#4b6c66",
      "#176d61",
      "#ffffff",
      "#c3ddd7",
      "#aa95ed",
      "#57cbb1"
    ]
  },
  "neon": {
    "name": "Neon",
    "dark": [
      "#180f26",
      "#2a183b",
      "#21152f",
      "#3d2654",
      "#f7eeff",
      "#ccb7dc",
      "#e9a1fa",
      "#321140",
      "#55396e",
      "#b850ed",
      "#3b8cff"
    ],
    "light": [
      "#fbf3ff",
      "#eedcf8",
      "#f8ebfd",
      "#e9d8f6",
      "#42264f",
      "#765f83",
      "#8626a1",
      "#ffffff",
      "#d9bce9",
      "#cf78f1",
      "#82b0ff"
    ]
  },
  "ocean": {
    "name": "Ocean",
    "dark": [
      "#0b1c2b",
      "#16334a",
      "#10283b",
      "#21445a",
      "#e9f8ff",
      "#a9c8da",
      "#7fd8ff",
      "#092738",
      "#36576c",
      "#2867d8",
      "#29cce0"
    ],
    "light": [
      "#edf8ff",
      "#d4eaf8",
      "#e7f4fd",
      "#d1e6f4",
      "#173b54",
      "#4e6d83",
      "#14669b",
      "#ffffff",
      "#b8d7e9",
      "#71a7f1",
      "#53d5df"
    ]
  },
  "sunset": {
    "name": "Sunset",
    "dark": [
      "#26161d",
      "#442530",
      "#35202a",
      "#57343d",
      "#fff2eb",
      "#dfbeb6",
      "#ffb590",
      "#43201a",
      "#66434a",
      "#e76b7f",
      "#f4a44b"
    ],
    "light": [
      "#fff5ee",
      "#f5dfd3",
      "#fcebe1",
      "#f2d9ce",
      "#57382e",
      "#855e51",
      "#a34328",
      "#ffffff",
      "#e5c4b5",
      "#fa9a9d",
      "#ffc372"
    ]
  },
  "forest": {
    "name": "Forest",
    "dark": [
      "#14221c",
      "#243c2b",
      "#1c3025",
      "#314b37",
      "#eff8eb",
      "#b6cbb3",
      "#b2df93",
      "#203418",
      "#45604a",
      "#5ea477",
      "#d1bd66"
    ],
    "light": [
      "#f1f8ed",
      "#dcebd4",
      "#eaf3e4",
      "#d6e7ce",
      "#2f4931",
      "#5a7457",
      "#356d36",
      "#ffffff",
      "#c4d9bd",
      "#8bc493",
      "#d4c57e"
    ]
  }
};
function clean(v){return typeof v==='string'&&Object.hasOwn(palettes,v)?v:'classic';}
function palette(v,dark){const p=palettes[clean(v)];return p?Object.fromEntries(["bg","chrome","toolbar","raised","text","muted","accent","onAccent","line","glowA","glowB"].map((k,i)=>[k,p[dark?'dark':'light'][i]])):null;}
module.exports={clean,palette,ids:['classic',...Object.keys(palettes)]};
