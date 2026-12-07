(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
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
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
