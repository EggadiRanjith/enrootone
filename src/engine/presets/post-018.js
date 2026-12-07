(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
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
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
