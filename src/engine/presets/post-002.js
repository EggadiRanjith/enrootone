(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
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
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
