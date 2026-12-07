(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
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
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
