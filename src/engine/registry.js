(function () {
  window.PRESSROOM_POSTURES = [
  {
    "id": "all",
    "label": "All Families",
    "count": 18
  },
  {
    "id": "full-photo-cover",
    "label": "Full Photo Cover",
    "count": 3
  },
  {
    "id": "photo-above-panel",
    "label": "Photo + Panel",
    "count": 2
  },
  {
    "id": "dark-masthead-photo",
    "label": "Dark Masthead",
    "count": 2
  },
  {
    "id": "type-first-image-below",
    "label": "Typography First",
    "count": 3
  },
  {
    "id": "ticker-band",
    "label": "Breaking Ticker",
    "count": 2
  },
  {
    "id": "side-accent-report",
    "label": "Side Accent Report",
    "count": 1
  },
  {
    "id": "split-photo-left",
    "label": "Split Photo Left",
    "count": 1
  },
  {
    "id": "public-service-card",
    "label": "Public Service",
    "count": 1
  },
  {
    "id": "data-explainer-blocks",
    "label": "Data & Explainer",
    "count": 1
  },
  {
    "id": "framed-photo-panel",
    "label": "Framed Photo",
    "count": 1
  },
  {
    "id": "sports-score-cover",
    "label": "Sports Score",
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
      "#111927",
      "#23395b",
      "#dc2626"
    ],
    "style": {
      "bg": "#faf7f0",
      "surface": "#ffffff",
      "ink": "#141619",
      "muted": "#525866",
      "accent": "#dc2626",
      "accentInk": "#ffffff",
      "line": "#e4ded2",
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
      "#130d21",
      "#371d59",
      "#f43f5e"
    ],
    "style": {
      "bg": "#0b0d14",
      "surface": "#161a26",
      "ink": "#f8fafc",
      "muted": "#a3adc2",
      "accent": "#f43f5e",
      "accentInk": "#ffffff",
      "line": "#283044",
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
      "#082924",
      "#115e59",
      "#f59e0b"
    ],
    "style": {
      "bg": "#ebf5f2",
      "surface": "#ffffff",
      "ink": "#0d2622",
      "muted": "#496963",
      "accent": "#0d9488",
      "accentInk": "#ffffff",
      "line": "#c5e2dc",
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
      "#09152b",
      "#183a70",
      "#38bdf8"
    ],
    "style": {
      "bg": "#091124",
      "surface": "#122140",
      "ink": "#f0f7ff",
      "muted": "#9ebae0",
      "accent": "#38bdf8",
      "accentInk": "#071324",
      "line": "#1f3561",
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
      "#2b180e",
      "#6b3819",
      "#ea580c"
    ],
    "style": {
      "bg": "#fbf4ea",
      "surface": "#ffffff",
      "ink": "#21150c",
      "muted": "#6e5645",
      "accent": "#c2410c",
      "accentInk": "#ffffff",
      "line": "#ead9c5",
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
      "#1c120d",
      "#4d3018",
      "#f59e0b"
    ],
    "style": {
      "bg": "#14100e",
      "surface": "#221a16",
      "ink": "#fdf8f0",
      "muted": "#c8b7a6",
      "accent": "#f59e0b",
      "accentInk": "#14100c",
      "line": "#3d2f27",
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
      "#29111c",
      "#63223e",
      "#be123c"
    ],
    "style": {
      "bg": "#f9f2f4",
      "surface": "#ffffff",
      "ink": "#1f1217",
      "muted": "#69515a",
      "accent": "#be123c",
      "accentInk": "#ffffff",
      "line": "#ebd5dc",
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
      "#14213d",
      "#29457d",
      "#e11d48"
    ],
    "style": {
      "bg": "#fcfaf4",
      "surface": "#ffffff",
      "ink": "#111827",
      "muted": "#4b5563",
      "accent": "#e11d48",
      "accentInk": "#ffffff",
      "line": "#e5e0d5",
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
      "#0b2624",
      "#165954",
      "#10b981"
    ],
    "style": {
      "bg": "#ecfdf8",
      "surface": "#ffffff",
      "ink": "#0c2421",
      "muted": "#3f6660",
      "accent": "#059669",
      "accentInk": "#ffffff",
      "line": "#bce6db",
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
      "#12131c",
      "#26293d",
      "#eab308"
    ],
    "style": {
      "bg": "#0f1117",
      "surface": "#181c26",
      "ink": "#fafaf9",
      "muted": "#a8b0c2",
      "accent": "#eab308",
      "accentInk": "#121008",
      "line": "#2a3142",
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
      "#360b0b",
      "#7f1d1d",
      "#ef4444"
    ],
    "style": {
      "bg": "#ffffff",
      "surface": "#fff8f8",
      "ink": "#18181b",
      "muted": "#52525b",
      "accent": "#dc2626",
      "accentInk": "#ffffff",
      "line": "#f1d5d5",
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
      "#091a36",
      "#1e40af",
      "#3b82f6"
    ],
    "style": {
      "bg": "#081226",
      "surface": "#112244",
      "ink": "#f1f5ff",
      "muted": "#9cb6de",
      "accent": "#2563eb",
      "accentInk": "#ffffff",
      "line": "#223b6e",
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
      "#08211b",
      "#134e41",
      "#d97706"
    ],
    "style": {
      "bg": "#0b1f1a",
      "surface": "#122e27",
      "ink": "#f4f7f5",
      "muted": "#9ec2b8",
      "accent": "#f59e0b",
      "accentInk": "#171104",
      "line": "#1f473d",
      "dark": true,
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
      "#1c0d2e",
      "#4c1d95",
      "#c084fc"
    ],
    "style": {
      "bg": "#150c24",
      "surface": "#221438",
      "ink": "#f7f3ff",
      "muted": "#b8a8d9",
      "accent": "#a855f7",
      "accentInk": "#ffffff",
      "line": "#38225c",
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
      "#0d1b3e",
      "#1e3a8a",
      "#2563eb"
    ],
    "style": {
      "bg": "#eef4ff",
      "surface": "#ffffff",
      "ink": "#0f172a",
      "muted": "#475569",
      "accent": "#1d4ed8",
      "accentInk": "#ffffff",
      "line": "#c7d9fc",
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
      "#261015",
      "#5e232c",
      "#f97316"
    ],
    "style": {
      "bg": "#160d10",
      "surface": "#24161a",
      "ink": "#fff7f5",
      "muted": "#d4b4ad",
      "accent": "#f97316",
      "accentInk": "#ffffff",
      "line": "#3d242b",
      "dark": true,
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
      "#2b0f16",
      "#6b2131",
      "#f59e0b"
    ],
    "style": {
      "bg": "#1c0e13",
      "surface": "#2c171f",
      "ink": "#fff9f0",
      "muted": "#d6bfb6",
      "accent": "#f59e0b",
      "accentInk": "#1a0e04",
      "line": "#472531",
      "dark": true,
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
      "#052013",
      "#115232",
      "#22c55e"
    ],
    "style": {
      "bg": "#07170f",
      "surface": "#0f2b1d",
      "ink": "#f2fbf6",
      "muted": "#9ec7b1",
      "accent": "#22c55e",
      "accentInk": "#041c0d",
      "line": "#1c4530",
      "dark": true,
      "font": "sans",
      "badge": "box",
      "border": "clean",
      "radius": 10
    }
  }
];
})();
