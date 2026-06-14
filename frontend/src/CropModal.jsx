import { useState, useEffect, useRef, useCallback } from "react";
import ReactCrop from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";

const OUTPUT_PX = 300;

export default function CropModal({ file, onConfirm, onCancel }) {
  const [imgSrc, setImgSrc] = useState("");
  const [crop, setCrop] = useState();
  const [completedCrop, setCompletedCrop] = useState(null);
  const imgRef = useRef(null);

  useEffect(() => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => setImgSrc(e.target.result);
    reader.readAsDataURL(file);
  }, [file]);

  const onImageLoad = (e) => {
    const { width, height } = e.currentTarget;
    // Default crop: upper-center square — where the face usually is in character art
    const size = Math.min(width, height) * 0.55;
    const c = {
      unit: "px",
      x: (width - size) / 2,
      y: height * 0.04,
      width: size,
      height: size,
    };
    setCrop(c);
    setCompletedCrop(c);
  };

  const handleConfirm = useCallback(() => {
    if (!completedCrop?.width || !imgRef.current) return;
    const image = imgRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT_PX;
    canvas.height = OUTPUT_PX;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";

    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;

    ctx.drawImage(
      image,
      completedCrop.x * scaleX,
      completedCrop.y * scaleY,
      completedCrop.width * scaleX,
      completedCrop.height * scaleY,
      0, 0,
      OUTPUT_PX,
      OUTPUT_PX,
    );

    canvas.toBlob((blob) => { if (blob) onConfirm(blob); }, "image/jpeg", 0.92);
  }, [completedCrop, onConfirm]);

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)",
      display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200,
    }}>
      <div style={{
        background: "#13131f", border: "1px solid #44415a", borderRadius: 8,
        padding: 20, display: "flex", flexDirection: "column", gap: 12,
        maxWidth: "90vw",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 24 }}>
          <h2 style={{ fontSize: 15 }}>Crop to Face</h2>
          <span style={{ fontSize: 12, color: "#9a91b0" }}>Drag the circle to frame the face</span>
        </div>

        {imgSrc && (
          <div style={{ overflow: "auto", maxHeight: "65vh", display: "flex", justifyContent: "center" }}>
            <ReactCrop
              crop={crop}
              onChange={(c) => setCrop(c)}
              onComplete={(c) => setCompletedCrop(c)}
              aspect={1}
              circularCrop
            >
              <img
                ref={imgRef}
                src={imgSrc}
                onLoad={onImageLoad}
                style={{ maxHeight: "60vh", maxWidth: "80vw", display: "block" }}
                alt="crop source"
              />
            </ReactCrop>
          </div>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={handleConfirm}
            disabled={!completedCrop?.width}
            style={{ background: "#7c6fcd", color: "#fff", flex: 1, padding: "8px 0" }}
          >
            Apply
          </button>
          <button
            onClick={onCancel}
            style={{ background: "#44415a", color: "#e8e0f0", flex: 1, padding: "8px 0" }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
