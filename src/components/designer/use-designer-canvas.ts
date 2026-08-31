"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Canvas, FabricImage, FabricObject, Textbox, Rect, Circle, Line } from "fabric";
import { CANVAS_WIDTH, CANVAS_HEIGHT, type PrintableAreaRect, type DesignWarning } from "@/lib/design-types";
import { HistoryStack } from "@/lib/designer/history";
import { isFullyInside, isCompletelyOutside, isLikelyBlurry } from "@/lib/designer/object-utils";

export type LayerItem = {
  id: string;
  type: string;
  label: string;
  locked: boolean;
  visible: boolean;
  active: boolean;
};

export type SelectedObjectSnapshot = {
  id: string;
  type: string;
  left: number;
  top: number;
  width: number;
  height: number;
  angle: number;
  opacity: number;
  fill: string;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  fontStyle?: string;
  textAlign?: string;
  charSpacing?: number;
  lineHeight?: number;
};

const idMap = new WeakMap<FabricObject, string>();
let idCounter = 0;
function objectId(obj: FabricObject): string {
  let id = idMap.get(obj);
  if (!id) {
    id = `obj-${++idCounter}`;
    idMap.set(obj, id);
  }
  return id;
}

function labelFor(obj: FabricObject): string {
  if (obj.type === "textbox") return `Text: ${(obj as Textbox).text?.slice(0, 18) || "Untitled"}`;
  if (obj.type === "image") return "Image";
  if (obj.type === "rect") return "Rectangle";
  if (obj.type === "circle") return "Circle";
  if (obj.type === "line") return "Line";
  return obj.type ?? "Object";
}

function snapshotOf(obj: FabricObject): SelectedObjectSnapshot {
  const base: SelectedObjectSnapshot = {
    id: objectId(obj),
    type: obj.type ?? "object",
    left: Math.round(obj.left ?? 0),
    top: Math.round(obj.top ?? 0),
    width: Math.round(obj.getScaledWidth()),
    height: Math.round(obj.getScaledHeight()),
    angle: Math.round(obj.angle ?? 0),
    opacity: obj.opacity ?? 1,
    fill: typeof obj.fill === "string" ? obj.fill : "#000000",
  };
  if (obj.type === "textbox") {
    const tb = obj as Textbox;
    base.text = tb.text;
    base.fontFamily = tb.fontFamily;
    base.fontSize = tb.fontSize;
    base.fontWeight = String(tb.fontWeight ?? "normal");
    base.fontStyle = tb.fontStyle;
    base.textAlign = tb.textAlign;
    base.charSpacing = tb.charSpacing;
    base.lineHeight = tb.lineHeight;
  }
  return base;
}

export function useDesignerCanvas() {
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const fabricRef = useRef<Canvas | null>(null);
  const historyRef = useRef(new HistoryStack<string>());
  const suppressHistoryRef = useRef(false);
  const printAreaRef = useRef<PrintableAreaRect | null>(null);

  const [ready, setReady] = useState(false);
  const [layers, setLayers] = useState<LayerItem[]>([]);
  const [selected, setSelected] = useState<SelectedObjectSnapshot | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [warnings, setWarnings] = useState<DesignWarning[]>([]);

  const refreshLayers = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObject();
    const items = canvas
      .getObjects()
      .filter((o) => !o.excludeFromExport)
      .map((o) => ({
        id: objectId(o),
        type: o.type ?? "object",
        label: labelFor(o),
        locked: !o.selectable,
        visible: o.visible !== false,
        active: o === active,
      }))
      .reverse();
    setLayers(items);
  }, []);

  const refreshWarnings = useCallback(() => {
    const canvas = fabricRef.current;
    const area = printAreaRef.current;
    if (!canvas || !area) {
      setWarnings([]);
      return;
    }
    const next: DesignWarning[] = [];
    for (const obj of canvas.getObjects()) {
      if (obj.excludeFromExport) continue;
      const bounds = { left: obj.left ?? 0, top: obj.top ?? 0, width: obj.getScaledWidth(), height: obj.getScaledHeight() };
      if (isCompletelyOutside(bounds, area)) {
        next.push({ level: "warning", message: "One of your elements is completely outside the printable area." });
      } else if (!isFullyInside(bounds, area)) {
        next.push({ level: "warning", message: "Part of your design is outside the printable area." });
      }
      if (obj.type === "image") {
        const img = obj as FabricImage;
        const nativeWidth = img.width || 0;
        if (isLikelyBlurry(nativeWidth, bounds.width)) {
          next.push({ level: "warning", message: "Your design may appear blurry when printed." });
        }
      }
    }
    setWarnings(next);
  }, []);

  const refreshSelection = useCallback(() => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    setSelected(obj ? snapshotOf(obj) : null);
  }, []);

  const pushHistory = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas || suppressHistoryRef.current) return;
    const json = JSON.stringify(canvas.toJSON());
    historyRef.current.push(json);
    setCanUndo(historyRef.current.canUndo);
    setCanRedo(historyRef.current.canRedo);
  }, []);

  const onMutate = useCallback(() => {
    refreshLayers();
    refreshSelection();
    refreshWarnings();
    pushHistory();
  }, [refreshLayers, refreshSelection, refreshWarnings, pushHistory]);

  // init
  useEffect(() => {
    if (!canvasElRef.current || fabricRef.current) return;
    const canvas = new Canvas(canvasElRef.current, {
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      backgroundColor: "",
      preserveObjectStacking: true,
      selection: true,
    });
    fabricRef.current = canvas;

    const onSelection = () => refreshSelection();
    const onCleared = () => setSelected(null);
    const onModified = () => onMutate();
    const onAdded = () => onMutate();
    const onRemoved = () => onMutate();

    canvas.on("selection:created", onSelection);
    canvas.on("selection:updated", onSelection);
    canvas.on("selection:cleared", onCleared);
    canvas.on("object:modified", onModified);
    canvas.on("object:added", onAdded);
    canvas.on("object:removed", onRemoved);

    // lightweight center-snap guides
    let guideV: Line | null = null;
    let guideH: Line | null = null;
    const clearGuides = () => {
      if (guideV) canvas.remove(guideV);
      if (guideH) canvas.remove(guideH);
      guideV = null;
      guideH = null;
    };
    const onMoving = (e: { target?: FabricObject }) => {
      const obj = e.target;
      const area = printAreaRef.current;
      if (!obj) return;
      clearGuides();
      const tolerance = 6;
      const objCenterX = (obj.left ?? 0) + obj.getScaledWidth() / 2;
      const objCenterY = (obj.top ?? 0) + obj.getScaledHeight() / 2;
      const targetCenterX = area ? area.x + area.width / 2 : CANVAS_WIDTH / 2;
      const targetCenterY = area ? area.y + area.height / 2 : CANVAS_HEIGHT / 2;

      if (Math.abs(objCenterX - targetCenterX) < tolerance) {
        obj.set({ left: targetCenterX - obj.getScaledWidth() / 2 });
        guideV = new Line([targetCenterX, 0, targetCenterX, CANVAS_HEIGHT], {
          stroke: "#ff4e1f",
          strokeWidth: 1,
          selectable: false,
          evented: false,
          excludeFromExport: true,
          strokeDashArray: [4, 4],
        });
        canvas.add(guideV);
      }
      if (Math.abs(objCenterY - targetCenterY) < tolerance) {
        obj.set({ top: targetCenterY - obj.getScaledHeight() / 2 });
        guideH = new Line([0, targetCenterY, CANVAS_WIDTH, targetCenterY], {
          stroke: "#ff4e1f",
          strokeWidth: 1,
          selectable: false,
          evented: false,
          excludeFromExport: true,
          strokeDashArray: [4, 4],
        });
        canvas.add(guideH);
      }
    };
    const onMoved = () => clearGuides();

    canvas.on("object:moving", onMoving);
    canvas.on("mouse:up", onMoved);

    historyRef.current.reset(JSON.stringify(canvas.toJSON()));
    setReady(true);

    return () => {
      canvas.dispose();
      fabricRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setPrintArea = useCallback((area: PrintableAreaRect | null) => {
    printAreaRef.current = area;
    refreshWarnings();
  }, [refreshWarnings]);

  const loadSideJson = useCallback(
    async (json: Record<string, unknown> | null) => {
      const canvas = fabricRef.current;
      if (!canvas) return;
      suppressHistoryRef.current = true;
      canvas.clear();
      if (json) {
        await canvas.loadFromJSON(json);
      }
      canvas.requestRenderAll();
      suppressHistoryRef.current = false;
      historyRef.current.reset(JSON.stringify(canvas.toJSON()));
      setCanUndo(false);
      setCanRedo(false);
      refreshLayers();
      refreshSelection();
      refreshWarnings();
    },
    [refreshLayers, refreshSelection, refreshWarnings]
  );

  const exportSideJson = useCallback((): Record<string, unknown> | null => {
    const canvas = fabricRef.current;
    if (!canvas) return null;
    const objects = canvas.getObjects().filter((o) => !o.excludeFromExport);
    if (objects.length === 0) return null;
    return canvas.toJSON();
  }, []);

  const exportPreviewDataUrl = useCallback((): string | null => {
    const canvas = fabricRef.current;
    if (!canvas) return null;
    if (canvas.getObjects().filter((o) => !o.excludeFromExport).length === 0) return null;
    return canvas.toDataURL({ format: "png", multiplier: 0.4 });
  }, []);

  const addText = useCallback(() => {
    const canvas = fabricRef.current;
    const area = printAreaRef.current;
    if (!canvas) return;
    const centerX = area ? area.x + area.width / 2 : CANVAS_WIDTH / 2;
    const centerY = area ? area.y + area.height / 2 : CANVAS_HEIGHT / 2;
    const text = new Textbox("Your text", {
      left: centerX - 60,
      top: centerY - 15,
      fontSize: 28,
      fontFamily: "Inter",
      fill: "#131313",
      width: 160,
      textAlign: "center",
    });
    canvas.add(text);
    canvas.setActiveObject(text);
    canvas.requestRenderAll();
  }, []);

  const addImageFromDataUrl = useCallback(
    async (dataUrl: string) => {
      const canvas = fabricRef.current;
      const area = printAreaRef.current;
      if (!canvas) return;
      const img = await FabricImage.fromURL(dataUrl, { crossOrigin: "anonymous" });
      const target = area ?? { x: 150, y: 150, width: 300, height: 350 };
      const nativeW = img.width ?? 1;
      const nativeH = img.height ?? 1;
      const scale = Math.min(target.width / nativeW, target.height / nativeH);
      img.set({
        left: target.x + (target.width - nativeW * scale) / 2,
        top: target.y + (target.height - nativeH * scale) / 2,
        scaleX: scale,
        scaleY: scale,
      });
      canvas.add(img);
      canvas.setActiveObject(img);
      canvas.requestRenderAll();
    },
    []
  );

  const addShape = useCallback((kind: "rect" | "circle" | "line") => {
    const canvas = fabricRef.current;
    const area = printAreaRef.current;
    if (!canvas) return;
    const centerX = area ? area.x + area.width / 2 : CANVAS_WIDTH / 2;
    const centerY = area ? area.y + area.height / 2 : CANVAS_HEIGHT / 2;
    let shape: FabricObject;
    if (kind === "rect") {
      shape = new Rect({ left: centerX - 60, top: centerY - 40, width: 120, height: 80, fill: "#ff4e1f" });
    } else if (kind === "circle") {
      shape = new Circle({ left: centerX - 50, top: centerY - 50, radius: 50, fill: "#131313" });
    } else {
      shape = new Line([centerX - 70, centerY, centerX + 70, centerY], { stroke: "#131313", strokeWidth: 4 });
    }
    canvas.add(shape);
    canvas.setActiveObject(shape);
    canvas.requestRenderAll();
  }, []);

  const deleteSelected = useCallback(() => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj) return;
    canvas.remove(obj);
    canvas.discardActiveObject();
    canvas.requestRenderAll();
  }, []);

  const duplicateSelected = useCallback(async () => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj) return;
    const clone = await obj.clone();
    clone.set({ left: (obj.left ?? 0) + 20, top: (obj.top ?? 0) + 20 });
    canvas.add(clone);
    canvas.setActiveObject(clone);
    canvas.requestRenderAll();
  }, []);

  const updateSelected = useCallback((patch: Record<string, unknown>) => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj) return;

    if ("width" in patch && typeof patch.width === "number" && obj.width) {
      patch.scaleX = patch.width / obj.width;
      delete patch.width;
    }
    if ("height" in patch && typeof patch.height === "number" && obj.height) {
      patch.scaleY = patch.height / obj.height;
      delete patch.height;
    }
    obj.set(patch);
    obj.setCoords();
    canvas.requestRenderAll();
    onMutate();
  }, [onMutate]);

  const reorder = useCallback(
    (action: "front" | "back" | "forward" | "backward") => {
      const canvas = fabricRef.current;
      const obj = canvas?.getActiveObject();
      if (!canvas || !obj) return;
      if (action === "front") canvas.bringObjectToFront(obj);
      if (action === "back") canvas.sendObjectToBack(obj);
      if (action === "forward") canvas.bringObjectForward(obj);
      if (action === "backward") canvas.sendObjectBackwards(obj);
      canvas.requestRenderAll();
      refreshLayers();
      pushHistory();
    },
    [refreshLayers, pushHistory]
  );

  const selectLayer = useCallback((id: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj = canvas.getObjects().find((o) => objectId(o) === id);
    if (!obj) return;
    canvas.setActiveObject(obj);
    canvas.requestRenderAll();
    refreshSelection();
  }, [refreshSelection]);

  const toggleLayerLock = useCallback((id: string) => {
    const canvas = fabricRef.current;
    const obj = canvas?.getObjects().find((o) => objectId(o) === id);
    if (!canvas || !obj) return;
    const locked = !obj.selectable;
    obj.set({ selectable: locked, evented: locked });
    canvas.requestRenderAll();
    refreshLayers();
  }, [refreshLayers]);

  const toggleLayerVisible = useCallback((id: string) => {
    const canvas = fabricRef.current;
    const obj = canvas?.getObjects().find((o) => objectId(o) === id);
    if (!canvas || !obj) return;
    obj.set({ visible: !(obj.visible !== false) });
    canvas.requestRenderAll();
    refreshLayers();
  }, [refreshLayers]);

  const deleteLayer = useCallback((id: string) => {
    const canvas = fabricRef.current;
    const obj = canvas?.getObjects().find((o) => objectId(o) === id);
    if (!canvas || !obj) return;
    canvas.remove(obj);
    canvas.requestRenderAll();
  }, []);

  const undo = useCallback(() => {
    const json = historyRef.current.undo();
    if (!json) return;
    const canvas = fabricRef.current;
    if (!canvas) return;
    suppressHistoryRef.current = true;
    canvas.loadFromJSON(JSON.parse(json)).then(() => {
      canvas.requestRenderAll();
      suppressHistoryRef.current = false;
      setCanUndo(historyRef.current.canUndo);
      setCanRedo(historyRef.current.canRedo);
      refreshLayers();
      refreshSelection();
      refreshWarnings();
    });
  }, [refreshLayers, refreshSelection, refreshWarnings]);

  const redo = useCallback(() => {
    const json = historyRef.current.redo();
    if (!json) return;
    const canvas = fabricRef.current;
    if (!canvas) return;
    suppressHistoryRef.current = true;
    canvas.loadFromJSON(JSON.parse(json)).then(() => {
      canvas.requestRenderAll();
      suppressHistoryRef.current = false;
      setCanUndo(historyRef.current.canUndo);
      setCanRedo(historyRef.current.canRedo);
      refreshLayers();
      refreshSelection();
      refreshWarnings();
    });
  }, [refreshLayers, refreshSelection, refreshWarnings]);

  return {
    canvasElRef,
    ready,
    layers,
    selected,
    warnings,
    canUndo,
    canRedo,
    setPrintArea,
    loadSideJson,
    exportSideJson,
    exportPreviewDataUrl,
    addText,
    addImageFromDataUrl,
    addShape,
    deleteSelected,
    duplicateSelected,
    updateSelected,
    reorder,
    selectLayer,
    toggleLayerLock,
    toggleLayerVisible,
    deleteLayer,
    undo,
    redo,
  };
}
