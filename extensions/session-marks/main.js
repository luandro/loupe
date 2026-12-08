Loupe.ext.register("sf.session-marks", {
  activate: function (api) {
    var seen = [];
    api.on("viewEnter", function (view) {
      if (view && seen.indexOf(view) < 0) seen.push(view);
    });
    api.addInspectorSection({
      id: "marks",
      title: "ext.sf.session-marks.section",
      when: "any",
      render: function (el) {
        el.className = "meta";
        el.textContent = seen.length
          ? api.t("visited", { list: seen.join(", ") })
          : api.t("none");
      }
    });
  }
});
