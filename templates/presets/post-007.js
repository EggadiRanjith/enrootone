(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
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
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
