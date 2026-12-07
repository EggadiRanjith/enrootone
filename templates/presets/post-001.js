(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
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
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
