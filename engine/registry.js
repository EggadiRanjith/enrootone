(function () {
  window.PRESSROOM_POSTURES = [
  {
    "id": "all",
    "label": "All Postures",
    "count": 18
  },
  {
    "id": "full-photo-cover",
    "label": "Full-photo cover with headline at the bottom",
    "count": 3
  },
  {
    "id": "photo-above-panel",
    "label": "Photo above a clean text panel",
    "count": 2
  },
  {
    "id": "dark-masthead-photo",
    "label": "Dark newsroom masthead above the photo",
    "count": 2
  },
  {
    "id": "type-first-image-below",
    "label": "Typography-first, with the image below",
    "count": 3
  },
  {
    "id": "ticker-band",
    "label": "Breaking-news ticker band",
    "count": 2
  },
  {
    "id": "side-accent-report",
    "label": "Editorial report layout with a side accent",
    "count": 1
  },
  {
    "id": "split-photo-left",
    "label": "Split layout with photo on the left",
    "count": 1
  },
  {
    "id": "public-service-card",
    "label": "Public-service information card",
    "count": 1
  },
  {
    "id": "data-explainer-blocks",
    "label": "Data/explainer layout with information blocks",
    "count": 1
  },
  {
    "id": "framed-photo-panel",
    "label": "Framed photo with a separate story panel",
    "count": 1
  },
  {
    "id": "sports-score-cover",
    "label": "Full-photo sports score treatment",
    "count": 1
  }
];
  window.PRESSROOM_PRESET_FILES = ["post-001", "post-002", "post-003", "post-004", "post-005", "post-006", "post-007", "post-008", "post-009", "post-010", "post-011", "post-012", "post-013", "post-014", "post-015", "post-016", "post-017", "post-018"];
  window.PRESSROOM_TEMPLATES = [
  {
    "id": "post-001",
    "number": "001",
    "name": "Breaking Photo Lead",
    "useFor": "Major spot news with strong photo",
    "posture": "full-photo-cover",
    "postureLabel": "Full-photo cover with headline at the bottom",
    "variant": 0,
    "photoPalette": [
      "#142433",
      "#26465e",
      "#b3342a"
    ],
    "style": {
      "bg": "#f7f5ef",
      "surface": "#ffffff",
      "ink": "#171917",
      "muted": "#5c6059",
      "accent": "#b3342a",
      "accentInk": "#ffffff",
      "line": "#dedad0",
      "dark": false,
      "font": "serif",
      "badge": "dot",
      "border": "clean",
      "radius": 8
    }
  },
  {
    "id": "post-002",
    "number": "002",
    "name": "Midnight Editorial Cover",
    "useFor": "Evening address or prime spotlight",
    "posture": "full-photo-cover",
    "postureLabel": "Full-photo cover with headline at the bottom",
    "variant": 1,
    "photoPalette": [
      "#1c1324",
      "#3d2645",
      "#e04f43"
    ],
    "style": {
      "bg": "#111418",
      "surface": "#1a1f26",
      "ink": "#f4f6f8",
      "muted": "#9aa3ad",
      "accent": "#e04f43",
      "accentInk": "#ffffff",
      "line": "#2c333c",
      "dark": true,
      "font": "sans",
      "badge": "pill",
      "border": "clean",
      "radius": 10
    }
  },
  {
    "id": "post-003",
    "number": "003",
    "name": "Weather & Ground Feature",
    "useFor": "Rain, monsoon, or centered field photo",
    "posture": "full-photo-cover",
    "postureLabel": "Full-photo cover with headline at the bottom",
    "variant": 2,
    "photoPalette": [
      "#152922",
      "#265242",
      "#c78946"
    ],
    "style": {
      "bg": "#eff3ef",
      "surface": "#ffffff",
      "ink": "#18241d",
      "muted": "#58685d",
      "accent": "#1e6b4f",
      "accentInk": "#ffffff",
      "line": "#d3ded6",
      "dark": false,
      "font": "serif",
      "badge": "box",
      "border": "clean",
      "radius": 10
    }
  },
  {
    "id": "post-004",
    "number": "004",
    "name": "Midnight News Briefing",
    "useFor": "Floating panel below hero news photo",
    "posture": "photo-above-panel",
    "postureLabel": "Photo above a clean text panel",
    "variant": 1,
    "photoPalette": [
      "#0e1f33",
      "#1d456b",
      "#3b82f6"
    ],
    "style": {
      "bg": "#0d1624",
      "surface": "#152338",
      "ink": "#f2f6fc",
      "muted": "#9cb1cb",
      "accent": "#3b82f6",
      "accentInk": "#ffffff",
      "line": "#243957",
      "dark": true,
      "font": "sans",
      "badge": "pill",
      "border": "clean",
      "radius": 12
    }
  },
  {
    "id": "post-005",
    "number": "005",
    "name": "Cabinet & Policy Brief",
    "useFor": "Government release or policy photo",
    "posture": "photo-above-panel",
    "postureLabel": "Photo above a clean text panel",
    "variant": 0,
    "photoPalette": [
      "#241f18",
      "#54412c",
      "#b55d24"
    ],
    "style": {
      "bg": "#f4efe6",
      "surface": "#fdfbf7",
      "ink": "#211b14",
      "muted": "#6f6357",
      "accent": "#a4511a",
      "accentInk": "#ffffff",
      "line": "#e2d8c9",
      "dark": false,
      "font": "serif",
      "badge": "box",
      "border": "accent-top",
      "radius": 8
    }
  },
  {
    "id": "post-006",
    "number": "006",
    "name": "Prime Evening Masthead",
    "useFor": "Top headline dispatch with charcoal masthead",
    "posture": "dark-masthead-photo",
    "postureLabel": "Dark newsroom masthead above the photo",
    "variant": 0,
    "photoPalette": [
      "#1f1814",
      "#473222",
      "#d97706"
    ],
    "style": {
      "bg": "#171412",
      "surface": "#221d19",
      "ink": "#faf6f0",
      "muted": "#bfb2a4",
      "accent": "#e08e26",
      "accentInk": "#14100c",
      "line": "#382f27",
      "dark": true,
      "font": "serif",
      "badge": "box",
      "border": "clean",
      "radius": 10
    }
  },
  {
    "id": "post-007",
    "number": "007",
    "name": "Weekend Special Edition",
    "useFor": "Deep regional cover story with accent band",
    "posture": "dark-masthead-photo",
    "postureLabel": "Dark newsroom masthead above the photo",
    "variant": 1,
    "photoPalette": [
      "#1d1d24",
      "#3d3b4f",
      "#9e5c2b"
    ],
    "style": {
      "bg": "#f5f1ea",
      "surface": "#ffffff",
      "ink": "#1b1917",
      "muted": "#66605a",
      "accent": "#9a471f",
      "accentInk": "#ffffff",
      "line": "#dfd6ca",
      "dark": false,
      "font": "serif",
      "badge": "dot",
      "border": "clean",
      "radius": 8
    }
  },
  {
    "id": "post-008",
    "number": "008",
    "name": "Broadsheet Statement",
    "useFor": "Headline-led broadsheet with image below",
    "posture": "type-first-image-below",
    "postureLabel": "Typography-first, with the image below",
    "variant": 0,
    "photoPalette": [
      "#1d2b36",
      "#37566e",
      "#b3342a"
    ],
    "style": {
      "bg": "#f7f5ef",
      "surface": "#ffffff",
      "ink": "#181a18",
      "muted": "#62665f",
      "accent": "#b3342a",
      "accentInk": "#ffffff",
      "line": "#dedad0",
      "dark": false,
      "font": "serif",
      "badge": "dot",
      "border": "accent-top",
      "radius": 8
    }
  },
  {
    "id": "post-009",
    "number": "009",
    "name": "Official GO & Verdict",
    "useFor": "High Court ruling or official GO summary",
    "posture": "type-first-image-below",
    "postureLabel": "Typography-first, with the image below",
    "variant": 1,
    "photoPalette": [
      "#102624",
      "#1f544f",
      "#0f766e"
    ],
    "style": {
      "bg": "#eef4f3",
      "surface": "#ffffff",
      "ink": "#132423",
      "muted": "#516967",
      "accent": "#0f766e",
      "accentInk": "#ffffff",
      "line": "#cde0de",
      "dark": false,
      "font": "sans",
      "badge": "pill",
      "border": "hairline",
      "radius": 10
    }
  },
  {
    "id": "post-010",
    "number": "010",
    "name": "Obsidian Executive Brief",
    "useFor": "Dark typography-first analysis",
    "posture": "type-first-image-below",
    "postureLabel": "Typography-first, with the image below",
    "variant": 0,
    "photoPalette": [
      "#17171c",
      "#2d2e38",
      "#eab308"
    ],
    "style": {
      "bg": "#121316",
      "surface": "#1b1d22",
      "ink": "#f5f5f4",
      "muted": "#a1a4ad",
      "accent": "#e5a93c",
      "accentInk": "#14120c",
      "line": "#2d3038",
      "dark": true,
      "font": "sans",
      "badge": "bar",
      "border": "accent-top",
      "radius": 10
    }
  },
  {
    "id": "post-011",
    "number": "011",
    "name": "Flash Breaking Wire",
    "useFor": "Urgent breaking alert with red ticker band",
    "posture": "ticker-band",
    "postureLabel": "Breaking-news ticker band",
    "variant": 0,
    "photoPalette": [
      "#2b1616",
      "#662828",
      "#dc2626"
    ],
    "style": {
      "bg": "#f8f7f4",
      "surface": "#ffffff",
      "ink": "#18181b",
      "muted": "#5e6066",
      "accent": "#c81e1e",
      "accentInk": "#ffffff",
      "line": "#e2e0da",
      "dark": false,
      "font": "serif",
      "badge": "dot",
      "border": "clean",
      "radius": 6
    }
  },
  {
    "id": "post-012",
    "number": "012",
    "name": "Live Civic & Transit Wire",
    "useFor": "Metro, traffic, or power/weather alert",
    "posture": "ticker-band",
    "postureLabel": "Breaking-news ticker band",
    "variant": 1,
    "photoPalette": [
      "#0f1d2e",
      "#1c3c61",
      "#2563eb"
    ],
    "style": {
      "bg": "#0e1726",
      "surface": "#162338",
      "ink": "#f1f5fa",
      "muted": "#9cb1ca",
      "accent": "#2563eb",
      "accentInk": "#ffffff",
      "line": "#253959",
      "dark": true,
      "font": "sans",
      "badge": "pill",
      "border": "clean",
      "radius": 8
    }
  },
  {
    "id": "post-013",
    "number": "013",
    "name": "Accountability Dossier",
    "useFor": "Investigative or ground district dispatch",
    "posture": "side-accent-report",
    "postureLabel": "Editorial report layout with a side accent",
    "variant": 0,
    "photoPalette": [
      "#132620",
      "#224a3d",
      "#0f766e"
    ],
    "style": {
      "bg": "#edf4f2",
      "surface": "#ffffff",
      "ink": "#142623",
      "muted": "#536965",
      "accent": "#0f766e",
      "accentInk": "#ffffff",
      "line": "#cfe0dc",
      "dark": false,
      "font": "serif",
      "badge": "bar",
      "border": "clean",
      "radius": 8
    }
  },
  {
    "id": "post-014",
    "number": "014",
    "name": "Newsmaker Profile Split",
    "useFor": "Leader, doctor, or achiever portrait split",
    "posture": "split-photo-left",
    "postureLabel": "Split layout with photo on the left",
    "variant": 0,
    "photoPalette": [
      "#241826",
      "#4b2c52",
      "#9333ea"
    ],
    "style": {
      "bg": "#161321",
      "surface": "#211c30",
      "ink": "#f5f2fc",
      "muted": "#aca2c4",
      "accent": "#a855f7",
      "accentInk": "#ffffff",
      "line": "#352d4d",
      "dark": true,
      "font": "serif",
      "badge": "box",
      "border": "clean",
      "radius": 10
    }
  },
  {
    "id": "post-015",
    "number": "015",
    "name": "Citizen Service Advisory",
    "useFor": "Public health, exams, or welfare notice",
    "posture": "public-service-card",
    "postureLabel": "Public-service information card",
    "variant": 2,
    "photoPalette": [
      "#122136",
      "#1e3d6b",
      "#2563eb"
    ],
    "style": {
      "bg": "#f3f6fa",
      "surface": "#ffffff",
      "ink": "#111b2b",
      "muted": "#54657d",
      "accent": "#1d4ed8",
      "accentInk": "#ffffff",
      "line": "#d3deee",
      "dark": false,
      "font": "sans",
      "badge": "pill",
      "border": "hairline",
      "radius": 10
    }
  },
  {
    "id": "post-016",
    "number": "016",
    "name": "Numbers & Budget Explainer",
    "useFor": "Crores, % data, or job recruitment stats",
    "posture": "data-explainer-blocks",
    "postureLabel": "Data/explainer layout with information blocks",
    "variant": 0,
    "photoPalette": [
      "#291b14",
      "#5c3621",
      "#c2410c"
    ],
    "style": {
      "bg": "#f7f1ea",
      "surface": "#ffffff",
      "ink": "#241913",
      "muted": "#725e52",
      "accent": "#c2410c",
      "accentInk": "#ffffff",
      "line": "#e6d8cc",
      "dark": false,
      "font": "serif",
      "badge": "box",
      "border": "accent-top",
      "radius": 10
    }
  },
  {
    "id": "post-017",
    "number": "017",
    "name": "Heritage & Culture Frame",
    "useFor": "Festivals, temples, cinema, or arts frame",
    "posture": "framed-photo-panel",
    "postureLabel": "Framed photo with a separate story panel",
    "variant": 0,
    "photoPalette": [
      "#24181c",
      "#54303b",
      "#b45309"
    ],
    "style": {
      "bg": "#faf6ef",
      "surface": "#ffffff",
      "ink": "#1f1914",
      "muted": "#6e6156",
      "accent": "#b45309",
      "accentInk": "#ffffff",
      "line": "#e6dbcc",
      "dark": false,
      "font": "serif",
      "badge": "pill",
      "border": "clean",
      "radius": 12
    }
  },
  {
    "id": "post-018",
    "number": "018",
    "name": "Matchday Score Cover",
    "useFor": "Cricket, IPL, or tournament score card",
    "posture": "sports-score-cover",
    "postureLabel": "Full-photo sports score treatment",
    "variant": 0,
    "photoPalette": [
      "#0b2419",
      "#154d34",
      "#16a34a"
    ],
    "style": {
      "bg": "#0f1713",
      "surface": "#18241e",
      "ink": "#f2faf5",
      "muted": "#9cb8a8",
      "accent": "#16a34a",
      "accentInk": "#ffffff",
      "line": "#283d32",
      "dark": true,
      "font": "sans",
      "badge": "box",
      "border": "clean",
      "radius": 10
    }
  }
];
})();
