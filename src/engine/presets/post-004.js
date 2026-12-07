(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
  "id": "post-004",
  "number": "004",
  "name": "Midnight News Briefing",
  "useFor": "Floating panel below hero news photo",
  "posture": "photo-above-panel",
  "postureLabel": "Photo above a clean text panel",
  "variant": 1,
  "photoPalette": [
    "#0e1f33",
    "#1d456b",
    "#3b82f6"
  ],
  "style": {
    "bg": "#0d1624",
    "surface": "#152338",
    "ink": "#f2f6fc",
    "muted": "#9cb1cb",
    "accent": "#3b82f6",
    "accentInk": "#ffffff",
    "line": "#243957",
    "dark": true,
    "font": "sans",
    "badge": "pill",
    "border": "clean",
    "radius": 12
  }
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
