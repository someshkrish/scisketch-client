import React, { useState, useEffect, useRef } from "react";
import { Lock, Unlock, RotateCcw, X } from "lucide-react";

const inputClass =
  "text-sm px-3 py-1.5 rounded-md border border-gray-300 " +
  "hover:bg-gray-100 transition font-medium focus:outline-none";

const buttonClass =
  "text-sm px-3 py-1.5 rounded-md border border-gray-300 " +
  "hover:bg-gray-100 transition font-medium";

const TransformPanel = ({ shape, position, onUpdate, onClose }) => {
  const isCircle = shape?.type === "circle";
  const supportsDimensions =
    shape &&
    (shape.type === "rect" ||
      shape.type === "image" ||
      shape.type === "img" ||
      shape.type === "svg" ||
      isCircle);
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [rotation, setRotation] = useState(0);
  const [locked, setLocked] = useState(true);
  const [unit, setUnit] = useState("in");

  const originalRef = useRef(null);
  const isEditingRef = useRef(false);

  /* ---------------------------
   * Store original size
   * --------------------------- */
  useEffect(() => {
    if (!shape) return;

    originalRef.current = {
      width: shape.properties?.width,
      height: shape.properties?.height
    };
  }, [shape.id]);

  /* ---------------------------
   * Sync UI with shape
   * --------------------------- */
  useEffect(() => {
    if (!shape) return;
    if (isEditingRef.current) return;

    if (!supportsDimensions) {
      // text / arrow → DO NOT touch width/height inputs
      setWidth("");
      setHeight("");
      setRotation(Math.round(shape.transform?.rotation || 0));
      return;
    }

    let rawW = shape.properties?.width;
    let rawH = shape.properties?.height;
    if (isCircle) {
      rawW = shape.properties?.radius ? shape.properties.radius * 2 : 100;
      rawH = shape.properties?.radius ? shape.properties.radius * 2 : 100;
    }

    const w = Number(rawW) * (shape.transform?.scaleX || 1);
    const h = Number(rawH) * (shape.transform?.scaleY || 1);

    setWidth(w.toFixed(2));
    setHeight(h.toFixed(2));
    setRotation(Math.round(shape.transform?.rotation || 0));
  }, [shape, supportsDimensions, isCircle]);

  const applyDimensions = (w, h) => {
    if (isCircle) {
      onUpdate({
        radius: w / 2, // Map to radius natively
        scaleX: 1,
        scaleY: 1
      });
    } else {
      onUpdate({
        width: w,
        height: h,
        scaleX: 1,
        scaleY: 1
      });
    }
  };

  /* ---------------------------
   * Reset
   * --------------------------- */
  const RESET_WIDTH = 150;
  const RESET_HEIGHT = 100;

  const handleReset = () => {
    // Update shape FIRST
    onUpdate({
      width: RESET_WIDTH,
      height: RESET_HEIGHT,
      rotation: 0,
      scaleX: 1,
      scaleY: 1
    });

    // Update local UI state (optional but instant)
    setWidth(RESET_WIDTH);
    setHeight(RESET_HEIGHT);
    setRotation(0);
  };

  /* ---------------------------
   * Dimension handlers
   * --------------------------- */
  const handleWidthChange = (value) => {
    isEditingRef.current = true;
    setWidth(value);

    if (value === "" || value === "." || value.endsWith(".")) return;

    const w = Number(value);
    if (Number.isNaN(w)) return;

    if (locked) {
      const h = Number(height);
      const originalW = Number(originalRef.current?.width || shape.properties?.width || 100);
      const originalH = Number(originalRef.current?.height || shape.properties?.height || 100);
      if (!Number.isNaN(h) && h !== 0 && originalW !== 0) {
        const ratio = originalH / originalW;
        const newHeight = Number((w * ratio).toFixed(2));

        // 🔥 keep UI in sync
        setHeight(newHeight.toString());
        applyDimensions(w, newHeight);
        return;
      }
    }

    applyDimensions(w, Number(height) || w);
  };

  const handleHeightChange = (value) => {
    isEditingRef.current = true;
    setHeight(value);

    if (value === "" || value === "." || value.endsWith(".")) return;

    const h = Number(value);
    if (Number.isNaN(h)) return;

    if (locked) {
      const w = Number(width);
      const originalW = Number(originalRef.current?.width || shape.properties?.width || 100);
      const originalH = Number(originalRef.current?.height || shape.properties?.height || 100);
      if (!Number.isNaN(w) && w !== 0 && originalH !== 0) {
        const ratio = originalW / originalH;
        const newWidth = Number((h * ratio).toFixed(2));

        // 🔥 keep UI in sync
        setWidth(newWidth.toString());
        applyDimensions(newWidth, h);
        return;
      }
    }

    applyDimensions(Number(width) || h, h);
  };

  const handleWidthBlur = () => {
    isEditingRef.current = false;

    const num = Number(width);
    if (Number.isNaN(num)) {
      setWidth("100");
      applyDimensions(100, Number(height) || 100);
      return;
    }

    setWidth(num.toFixed(2));
    applyDimensions(num, Number(height) || num);
  };

  const handleHeightBlur = () => {
    isEditingRef.current = false;

    const num = Number(height);
    if (Number.isNaN(num)) {
      setHeight("100");
      applyDimensions(Number(width) || 100, 100);
      return;
    }

    setHeight(num.toFixed(2));
    applyDimensions(Number(width) || num, num);
  };


  /* ---------------------------
   * Rotation
   * --------------------------- */
  const handleRotation = (value) => {
    setRotation(value);
    onUpdate({ rotation: value });
  };

  if (!position) return null;

  return (
    <div
      className="transform-panel fixed z-50"
      onMouseDown={(e) => e.stopPropagation()}
      style={{
        left: position.x,
        top: position.y,
        transform: "translate(-50%)"
      }}
    >
      <div className="w-[320px] bg-white rounded-xl border border-gray-300 shadow-xl p-4 space-y-4">

        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-gray-800">Transform</span>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition"
            title="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Rotation */}
        {!isCircle && (
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">
              Rotation
            </label>

            <div className="flex items-center gap-3">
              <input
                type="number"
                value={rotation}
                onChange={(e) => handleRotation(+e.target.value)}
                className={`w-20 ${inputClass}`}
              />

              <input
                type="range"
                min={0}
                max={360}
                value={rotation}
                onChange={(e) => handleRotation(+e.target.value)}
                className="flex-1"
              />
              <button
                onClick={handleReset}
                className={`${buttonClass} flex items-center justify-center`}
                title="Reset size & rotation"
              >
                <RotateCcw size={16} />
              </button>
            </div>
          </div>
        )}

        {/* Units */}
        {supportsDimensions && (
          <>
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">
                Units
              </label>

              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className={`w-full ${inputClass}`}
              >
                <option value="in">in. (inches)</option>
                <option value="cm">cm (centimeters)</option>
                <option value="px">px (pixels)</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">
                Dimensions
              </label>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={width}
                  onChange={(e) => handleWidthChange(e.target.value)}
                  onBlur={handleWidthBlur}
                  className={`w-full ${inputClass}`}
                />

                <input
                  type="text"
                  value={height}
                  onChange={(e) => handleHeightChange(e.target.value)}
                  onBlur={handleHeightBlur}
                  className={`w-20 ${inputClass}`}
                />

                <button
                  onClick={() => setLocked(!locked)}
                  className={buttonClass}
                  title={locked ? "Unlock aspect ratio" : "Lock aspect ratio"}
                >
                  {locked ? <Lock size={16} /> : <Unlock size={16} />}
                </button>
              </div>
            </div>
          </>
        )}



      </div>
    </div>
  );
};

export default TransformPanel;