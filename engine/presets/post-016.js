(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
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
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
