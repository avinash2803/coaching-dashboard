(function () {
  function ensureStyles() {
    if (document.getElementById("photoCropperStyles")) return;
    const style = document.createElement("style");
    style.id = "photoCropperStyles";
    style.textContent = `
      #pcOverlay {
        position: fixed; inset: 0; background: rgba(15, 23, 42, 0.72);
        z-index: 99999; display: flex; align-items: center; justify-content: center;
        padding: 16px;
      }
      #pcModal {
        background: #fff; border-radius: 16px; padding: 20px; width: 100%;
        max-width: 360px; box-shadow: 0 20px 50px rgba(0,0,0,0.3); text-align: center;
        font-family: inherit;
      }
      #pcTitle { font-size: 16px; font-weight: 700; color: #0f172a; margin: 0 0 6px; }
      #pcHint { font-size: 12px; color: #64748b; margin: 0 0 14px; }
      #pcCanvasWrap {
        width: 260px; height: 260px; margin: 0 auto 14px; border-radius: 999px;
        overflow: hidden; border: 3px solid #16a34a; background: #0f172a;
        box-shadow: 0 6px 18px rgba(0,0,0,0.16); cursor: grab; touch-action: none;
        position: relative;
      }
      #pcCanvasWrap:active { cursor: grabbing; }
      #pcCanvas { width: 260px; height: 260px; display: block; }
      #pcZoomRow { display: flex; align-items: center; gap: 10px; margin: 0 0 16px; }
      #pcZoomRow span { font-size: 12px; color: #475569; min-width: 38px; text-align: left; }
      #pcZoom { flex: 1; accent-color: #16a34a; }
      #pcActions { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
      #pcActions button {
        border: none; border-radius: 8px; padding: 8px 14px; font-size: 13px;
        font-weight: 600; cursor: pointer;
      }
      #pcSaveBtn { background: #16a34a; color: #fff; }
      #pcSaveBtn:disabled { opacity: 0.6; cursor: wait; }
      #pcResetBtn { background: #e2e8f0; color: #1e293b; }
      #pcCancelBtn { background: #f1f5f9; color: #475569; }
      #pcError { color: #dc2626; font-size: 12px; margin-top: 8px; display: none; }
    `;
    document.head.appendChild(style);
  }

  window.openPhotoCropper = function ({ file, src, fileName, onSave, onCancel }) {
    ensureStyles();
    const existing = document.getElementById("pcOverlay");
    if (existing) existing.remove();

    const VIEW = 260;
    const OUT = 400;
    let objectUrl = null;
    const imgSrc = file ? (objectUrl = URL.createObjectURL(file)) : src;

    const overlay = document.createElement("div");
    overlay.id = "pcOverlay";
    overlay.innerHTML = `
      <div id="pcModal" role="dialog" aria-modal="true">
        <div id="pcTitle">Adjust Student Photo</div>
        <div id="pcHint">Drag to center face &bull; Use slider to zoom</div>
        <div id="pcCanvasWrap"><canvas id="pcCanvas" width="${VIEW}" height="${VIEW}"></canvas></div>
        <div id="pcZoomRow">
          <span>Zoom</span>
          <input id="pcZoom" type="range" min="1" max="4" step="0.02" value="1">
          <span id="pcZoomVal">1.0x</span>
        </div>
        <div id="pcActions">
          <button type="button" id="pcSaveBtn">Save Photo</button>
          <button type="button" id="pcResetBtn">Reset</button>
          <button type="button" id="pcCancelBtn">Cancel</button>
        </div>
        <div id="pcError"></div>
      </div>
    `;
    document.body.appendChild(overlay);

    const canvas = overlay.querySelector("#pcCanvas");
    const ctx = canvas.getContext("2d");
    const zoomInput = overlay.querySelector("#pcZoom");
    const zoomVal = overlay.querySelector("#pcZoomVal");
    const saveBtn = overlay.querySelector("#pcSaveBtn");
    const resetBtn = overlay.querySelector("#pcResetBtn");
    const cancelBtn = overlay.querySelector("#pcCancelBtn");
    const errEl = overlay.querySelector("#pcError");

    const img = new Image();
    img.crossOrigin = "anonymous";

    let baseScale = 1;
    let zoom = 1;
    let offsetX = 0;
    let offsetY = 0;
    let dragging = false;
    let startX = 0;
    let startY = 0;

    function clampOffsets() {
      const w = img.naturalWidth * baseScale * zoom;
      const h = img.naturalHeight * baseScale * zoom;
      const maxX = Math.max(0, (w - VIEW) / 2);
      const maxY = Math.max(0, (h - VIEW) / 2);
      offsetX = Math.max(-maxX, Math.min(maxX, offsetX));
      offsetY = Math.max(-maxY, Math.min(maxY, offsetY));
    }

    function draw() {
      if (!img.naturalWidth) return;
      clampOffsets();
      const w = img.naturalWidth * baseScale * zoom;
      const h = img.naturalHeight * baseScale * zoom;
      ctx.clearRect(0, 0, VIEW, VIEW);
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, VIEW, VIEW);
      ctx.drawImage(img, (VIEW - w) / 2 + offsetX, (VIEW - h) / 2 + offsetY, w, h);
    }

    function cleanup() {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      overlay.remove();
    }

    img.onload = () => {
      baseScale = Math.max(VIEW / img.naturalWidth, VIEW / img.naturalHeight);
      zoom = 1;
      zoomInput.value = "1";
      zoomVal.textContent = "1.0x";
      // Default slightly toward top so portrait faces start near center
      const h = img.naturalHeight * baseScale;
      offsetX = 0;
      offsetY = h > VIEW ? (h - VIEW) * 0.3 : 0;
      draw();
    };

    img.onerror = () => {
      errEl.textContent = "Could not load photo for cropping.";
      errEl.style.display = "block";
      saveBtn.disabled = true;
    };

    img.src = imgSrc;

    zoomInput.addEventListener("input", () => {
      zoom = parseFloat(zoomInput.value) || 1;
      zoomVal.textContent = zoom.toFixed(1) + "x";
      draw();
    });

    canvas.addEventListener("pointerdown", (e) => {
      dragging = true;
      startX = e.clientX - offsetX;
      startY = e.clientY - offsetY;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      offsetX = e.clientX - startX;
      offsetY = e.clientY - startY;
      draw();
    });
    canvas.addEventListener("pointerup", () => { dragging = false; });
    canvas.addEventListener("pointercancel", () => { dragging = false; });

    resetBtn.addEventListener("click", () => {
      zoom = 1;
      zoomInput.value = "1";
      zoomVal.textContent = "1.0x";
      const h = img.naturalHeight * baseScale;
      offsetX = 0;
      offsetY = h > VIEW ? (h - VIEW) * 0.3 : 0;
      draw();
    });

    cancelBtn.addEventListener("click", () => {
      cleanup();
      if (typeof onCancel === "function") onCancel();
    });

    saveBtn.addEventListener("click", () => {
      if (!img.naturalWidth) return;
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving...";
      try {
        clampOffsets();
        const outCanvas = document.createElement("canvas");
        outCanvas.width = OUT;
        outCanvas.height = OUT;
        const octx = outCanvas.getContext("2d");
        const factor = OUT / VIEW;
        const w = img.naturalWidth * baseScale * zoom * factor;
        const h = img.naturalHeight * baseScale * zoom * factor;
        octx.fillStyle = "#ffffff";
        octx.fillRect(0, 0, OUT, OUT);
        octx.drawImage(img, (OUT - w) / 2 + offsetX * factor, (OUT - h) / 2 + offsetY * factor, w, h);
        outCanvas.toBlob(async (blob) => {
          if (!blob) {
            errEl.textContent = "Crop failed. Please try again.";
            errEl.style.display = "block";
            saveBtn.disabled = false;
            saveBtn.textContent = "Save Photo";
            return;
          }
          try {
            await onSave(blob, fileName || "student-photo.jpg");
            cleanup();
          } catch (e) {
            errEl.textContent = "Upload failed. Please try again.";
            errEl.style.display = "block";
            saveBtn.disabled = false;
            saveBtn.textContent = "Save Photo";
          }
        }, "image/jpeg", 0.9);
      } catch (e) {
        errEl.textContent = "Could not export cropped photo.";
        errEl.style.display = "block";
        saveBtn.disabled = false;
        saveBtn.textContent = "Save Photo";
      }
    });
  };
})();
