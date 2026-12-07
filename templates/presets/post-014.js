(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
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
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
