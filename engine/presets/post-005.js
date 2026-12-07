(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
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
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
