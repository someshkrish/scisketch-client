/* konva-to-pptx-editable.js — v3 (transform-accurate engine) */


/* ───────────────────────────────────────── */
/* Utilities                                */
/* ───────────────────────────────────────── */

const xmlEsc = (s) =>
  String(s ?? "")
    .replace(/&/g,"&amp;")
    .replace(/</g,"&lt;")
    .replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;")
    .replace(/'/g,"&apos;");

const pxToEmuX = (px, slideW, EMU_W) =>
  Math.round((px / slideW) * EMU_W);

const pxToEmuY = (py, slideH, EMU_H) =>
  Math.round((py / slideH) * EMU_H);

const degreesToOxml = (deg=0) =>
  Math.round(((deg % 360)+360)%360 * 60000);

const parseColor = (color, grayscale = false) => {
  if (!color || color==="transparent" || color==="none") return null;
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.fillStyle = color;
  ctx.fillRect(0,0,1,1);
  const [r,g,b,a] = ctx.getImageData(0,0,1,1).data;
  
  if (grayscale) {
    const l = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    return {
      hex: `${l.toString(16).padStart(2,"0")}${l.toString(16).padStart(2,"0")}${l.toString(16).padStart(2,"0")}`.toUpperCase(),
      alpha: Math.round((a/255)*100000)
    };
  }

  return {
    hex: `${r.toString(16).padStart(2,"0")}${g.toString(16).padStart(2,"0")}${b.toString(16).padStart(2,"0")}`.toUpperCase(),
    alpha: Math.round((a/255)*100000)
  };
};

const solidFillXml = (color, opacity=1, grayscale=false) => {
  const c = parseColor(color, grayscale);
  if (!c) return `<a:noFill/>`;
  const alpha = Math.round(c.alpha * opacity);
  const aTag = alpha<100000?`<a:alpha val="${alpha}"/>`:"";
  return `<a:solidFill><a:srgbClr val="${c.hex}">${aTag}</a:srgbClr></a:solidFill>`;
};

/* ───────────────────────────────────────── */
/* Raster helpers                           */
/* ───────────────────────────────────────── */

const konvaNodeToPng = (node, grayscale = false, pixelRatio = 2) => {
  return new Promise((resolve) => {
    let dataURL = node.toDataURL({
      mimeType: "image/png",
      pixelRatio
    });

    if (grayscale) {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const id = ctx.getImageData(0, 0, c.width, c.height);
        const d  = id.data;
        for (let i = 0; i < d.length; i += 4) {
          const l = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
          d[i] = d[i + 1] = d[i + 2] = l;
        }
        ctx.putImageData(id, 0, 0);
        resolveBase64(c.toDataURL("image/png"));
      };
      img.src = dataURL;
    } else {
      resolveBase64(dataURL);
    }

    function resolveBase64(b64url) {
      const b64 = b64url.split(",")[1];
      resolve(b64); // Return Base64 string directly for Playwright boundary!
    }
  });
};


const buildArrow = (node, slideW, slideH, id, EMU_W, EMU_H, grayscale = false) => {

  const points = node.points();
  const absTransform = node.getAbsoluteTransform().copy();

  const p1 = absTransform.point({ x: points[0], y: points[1] });
  const p2 = absTransform.point({ x: points[2], y: points[3] });

  const stroke = node.stroke() || "#000";
  const strokeWidth = node.strokeWidth() || 2;
  const opacity = node.opacity() || 1;

  const color = parseColor(stroke, grayscale);
  const alpha = Math.round(color.alpha * opacity);

  const minX = Math.min(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const width = Math.abs(p2.x - p1.x);
  const height = Math.abs(p2.y - p1.y);

  return `
<p:cxnSp>
  <p:nvCxnSpPr>
    <p:cNvPr id="${id}" name="Arrow_${id}"/>
    <p:cNvCxnSpPr/>
    <p:nvPr/>
  </p:nvCxnSpPr>
  <p:spPr>
    <a:xfrm>
      <a:off x="${pxToEmuX(minX, slideW, EMU_W)}"
             y="${pxToEmuY(minY, slideH, EMU_H)}"/>
      <a:ext cx="${pxToEmuX(width, slideW, EMU_W)}"
             cy="${pxToEmuY(height, slideH, EMU_H)}"/>
    </a:xfrm>
    <a:prstGeom prst="line"><a:avLst/></a:prstGeom>
    <a:ln w="${pxToEmuX(strokeWidth, slideW, EMU_W)}">
      <a:solidFill>
        <a:srgbClr val="${color.hex}">
          <a:alpha val="${alpha}"/>
        </a:srgbClr>
      </a:solidFill>
      <a:tailEnd type="arrow"/>
    </a:ln>
  </p:spPr>
</p:cxnSp>`;
};

/* ───────────────────────────────────────── */
/* Core builders (LIVE NODE BASED)          */
/* ───────────────────────────────────────── */

const buildXfrmFromNode = (node, slideW, slideH, EMU_W, EMU_H) => {
  const box = node.getClientRect({ skipTransform:false });
  const x = node.x();
  const y = node.y();
  const width = node.width();
  const height = node.height();

  const rot = node.getAbsoluteRotation()||0;
  const rAttr = rot?` rot="${degreesToOxml(rot)}"`:"";
  return `
    <a:xfrm${rAttr}>
      <a:off x="${pxToEmuX(box.x,slideW,EMU_W)}"
             y="${pxToEmuY(box.y,slideH,EMU_H)}"/>
      <a:ext cx="${pxToEmuX(box.width,slideW,EMU_W)}"
             cy="${pxToEmuY(box.height,slideH,EMU_H)}"/>
    </a:xfrm>
  `;
};

/* TEXT */

const buildText = (node, slideW, slideH, id, EMU_W, EMU_H, grayscale = false) => {

  const abs = node.getAbsoluteTransform().copy();
  const topLeft = abs.point({ x: 0, y: 0 });

  const { scaleX = 1, scaleY = 1 } = abs.decompose();
  const width = node.width() * scaleX;
  const height = node.height() * scaleY;

  const text = node.text() || "";
  const fontSize = node.fontSize() || 18;
  // Konva takes a CSS font stack ('Georgia', serif); OOXML wants one typeface name.
  const fontFamily =
    (node.fontFamily() || "Calibri").split(",")[0].replace(/["']/g, "").trim() || "Calibri";
  const fontStyle = node.fontStyle() || "normal";
  const fill = node.fill() || "#000";
  const align = node.align() || "left";

  const algn = {left:"l",center:"ctr",right:"r",justify:"just"}[align] || "l";

  // Slide geometry is canvas px mapped onto EMU (96 px/inch, or less when the page is capped
  // at PowerPoint's max size), but font sizes and spacing in OOXML are points (12700 EMU each).
  // At 96 px/inch that is 0.75pt per px. `scale` folds in any node/group scaling, as the
  // position and size above already do via the absolute transform.
  const scale = scaleY || 1;
  const PX_TO_PT = EMU_W / slideW / 12700;
  const sz = Math.max(100, Math.round(fontSize * scale * PX_TO_PT * 100));
  const spc = Math.round((node.letterSpacing?.() || 0) * scale * PX_TO_PT * 100);
  // Exact line pitch (Konva lineHeight is a multiple of fontSize), so wrapping and the block's
  // height match the editor whatever the font's own metrics are.
  const lineHeightPts = Math.round(fontSize * scale * (node.lineHeight?.() || 1) * PX_TO_PT * 100);
  const pad = Math.round(
    pxToEmuX((node.padding?.() || 0) * scale, slideW, EMU_W)
  );

  const bold = fontStyle.includes("bold") ? 'b="1"' : 'b="0"';
  const italic = fontStyle.includes("italic") ? 'i="1"' : 'i="0"';

  const fillXml = solidFillXml(fill, 1, grayscale);

  const rPr =
    `<a:rPr lang="en-US" sz="${sz}" ${bold} ${italic} baseline="0" kern="0" spc="${spc}">
      ${fillXml}
      <a:latin typeface="${xmlEsc(fontFamily)}"/>
    </a:rPr>`;

  const paras = text.split("\n").map(t =>
    `<a:p>
       <a:pPr algn="${algn}">
         <a:lnSpc><a:spcPts val="${lineHeightPts}"/></a:lnSpc>
       </a:pPr>
       <a:r>${rPr}<a:t>${xmlEsc(t)}</a:t></a:r>
     </a:p>`
  ).join("");

  return `
<p:sp>
  <p:nvSpPr>
    <p:cNvPr id="${id}" name="Text_${id}"/>
    <p:cNvSpPr txBox="1"/>
    <p:nvPr/>
  </p:nvSpPr>
  <p:spPr>
    <a:xfrm>
      <a:off x="${pxToEmuX(topLeft.x, slideW, EMU_W)}"
             y="${pxToEmuY(topLeft.y, slideH, EMU_H)}"/>
      <a:ext cx="${pxToEmuX(width, slideW, EMU_W)}"
             cy="${pxToEmuY(height, slideH, EMU_H)}"/>
    </a:xfrm>
    <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
    <a:noFill/>
  </p:spPr>
  <p:txBody>
    <a:bodyPr wrap="square" anchor="t" lIns="${pad}" rIns="${pad}" tIns="${pad}" bIns="${pad}"/>
    <a:lstStyle/>
    ${paras}
  </p:txBody>
</p:sp>`;
};

/* RECT */

const buildRect = (node, slideW, slideH, id, EMU_W, EMU_H, grayscale = false) => {

  const box = node.getClientRect({ skipTransform: false });

  const cornerRadius = node.cornerRadius?.() || 0;
  const stroke = node.stroke();
  const strokeWidth = node.strokeWidth() || 0;
  const opacity = node.opacity() || 1;

  const lineXml = stroke && strokeWidth > 0
    ? `<a:ln w="${pxToEmuX(strokeWidth, slideW, EMU_W)}">
         ${solidFillXml(stroke, opacity, grayscale)}
       </a:ln>`
    : `<a:ln><a:noFill/></a:ln>`;

  let geomXml;

  if (cornerRadius > 0) {
    const adjVal = Math.min(
      100000,
      Math.round((cornerRadius / box.width) * 100000)
    );

    geomXml = `
      <a:prstGeom prst="roundRect">
        <a:avLst>
          <a:gd name="adj" fmla="val ${adjVal}"/>
        </a:avLst>
      </a:prstGeom>`;
  } else {
    geomXml = `
      <a:prstGeom prst="rect">
        <a:avLst/>
      </a:prstGeom>`;
  }

  return `
<p:sp>
  <p:nvSpPr>
    <p:cNvPr id="${id}" name="Rect_${id}"/>
    <p:cNvSpPr/>
    <p:nvPr/>
  </p:nvSpPr>
  <p:spPr>
    <a:xfrm>
      <a:off x="${pxToEmuX(box.x, slideW, EMU_W)}"
             y="${pxToEmuY(box.y, slideH, EMU_H)}"/>
      <a:ext cx="${pxToEmuX(box.width, slideW, EMU_W)}"
             cy="${pxToEmuY(box.height, slideH, EMU_H)}"/>
    </a:xfrm>
    ${geomXml}
    ${solidFillXml(node.fill(), opacity, grayscale)}
    ${lineXml}
  </p:spPr>
</p:sp>`;
};

/* ELLIPSE */

const buildEllipse = (node, slideW, slideH, id, EMU_W, EMU_H, grayscale = false) => {
  const stroke = node.stroke();
  const strokeWidth = node.strokeWidth() || 0;
  const opacity = node.opacity() || 1;

  const lineXml = stroke && strokeWidth > 0
    ? `<a:ln w="${pxToEmuX(strokeWidth, slideW,EMU_W)}">
         ${solidFillXml(stroke, opacity, grayscale)}
       </a:ln>`
    : `<a:ln><a:noFill/></a:ln>`;

  return `
<p:sp>
  <p:nvSpPr>
    <p:cNvPr id="${id}" name="Ellipse_${id}"/>
    <p:cNvSpPr/>
    <p:nvPr/>
  </p:nvSpPr>
  <p:spPr>
    ${buildXfrmFromNode(node,slideW,slideH, EMU_W, EMU_H)}
    <a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>
    ${solidFillXml(node.fill(), opacity, grayscale)}
    ${lineXml}
  </p:spPr>
</p:sp>`;
};

/* IMAGE (for raster + SVG) */

const buildImage = (node, slideW, slideH, id, rId, EMU_W, EMU_H) => `
<p:pic>
  <p:nvPicPr>
    <p:cNvPr id="${id}" name="Image_${id}"/>
    <p:cNvPicPr/>
    <p:nvPr/>
  </p:nvPicPr>
  <p:blipFill>
    <a:blip r:embed="${rId}"/>
    <a:stretch><a:fillRect/></a:stretch>
  </p:blipFill>
  <p:spPr>
    ${buildXfrmFromNode(node,slideW,slideH, EMU_W, EMU_H)}
    <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
  </p:spPr>
</p:pic>`;

/* ───────────────────────────────────────── */
/* Dispatcher                               */
/* ───────────────────────────────────────── */

export const generateEditableSlideXml = async (
  stageJson,
  slideW,
  slideH,
  title = "Slide",
  stage,
  EMU_W,
  EMU_H,
  grayscale = false,
  pixelRatio = 2
) => {


   if (!stage) {
       return { xml: "", mediaFiles: [] };
     }

  let id = 1;
  let mediaCounter = 0;
  const mediaFiles = [];
  const xmlParts = [];

  const NODE_SELECTOR =
    "Shape, Rect, Circle, Ellipse, Line, Arrow, Text, Image, Path, RegularPolygon, Star, Wedge, Arc";
  const allNodes = stage.find(NODE_SELECTOR);

  // ── Group flattening ──────────────────────────────────────────────────────
  // Rasterizing every path on its own explodes for imported illustrations (hundreds of paths per
  // slide -> hundreds of canvases and embedded pictures, which crashes the headless browser).
  // Instead, a group made only of raster-type shapes becomes ONE picture; a mixed group with a
  // large number of raster shapes is flattened too so its paths still can't multiply.
  const RASTER_TYPES = new Set(["Image", "Path", "Shape", "RegularPolygon", "Star", "Wedge", "Arc"]);
  const NATIVE_TYPES = new Set(["Text", "Rect", "Circle", "Ellipse", "Arrow"]);
  const MANY_RASTER = 30;

  const groupCounts = new Map();
  const countsOf = (group) => {
    if (!groupCounts.has(group)) {
      let native = 0;
      let raster = 0;
      group.find(NODE_SELECTOR).forEach((n) => {
        if (NATIVE_TYPES.has(n.className)) native++;
        else if (RASTER_TYPES.has(n.className)) raster++;
      });
      groupCounts.set(group, { native, raster });
    }
    return groupCounts.get(group);
  };

  // Highest ancestor group with only raster shapes, else the lowest one with too many of them.
  const flattenRoot = (node) => {
    let highestPure = null;
    let lowestMany = null;
    // Konva Groups carry `nodeType` but no `className`, so className can't be used to recognise them.
    for (let p = node.getParent(); p && p.nodeType === "Group"; p = p.getParent()) {
      const { native, raster } = countsOf(p);
      if (native === 0) highestPure = p;
      else if (!lowestMany && raster > MANY_RASTER) lowestMany = p;
    }
    return highestPure || lowestMany;
  };

  const flattenedGroups = new Set();
  for (const node of allNodes) {
    if (node.isVisible() && RASTER_TYPES.has(node.className)) {
      const root = flattenRoot(node);
      if (root) flattenedGroups.add(root);
    }
  }

  const flattenedOwner = (node) => {
    let owner = null;
    for (let p = node.getParent(); p; p = p.getParent()) {
      if (flattenedGroups.has(p)) owner = p;
    }
    return owner;
  };

  const emittedGroups = new Set();

  // The export page also mounts editor chrome (selection/transformer handles, guides) parked far
  // outside the slide -- e.g. at x = -100,000,000 px. They are invisible on the slide, but written
  // out they overflow PowerPoint's 32-bit coordinates and the whole file is rejected as corrupt.
  // Anything wholly outside the slide (or with non-finite bounds) is therefore skipped.
  const isOffSlide = (n) => {
    const r = n.getClientRect({ skipTransform: false });
    const sum = r.x + r.y + r.width + r.height;
    return !Number.isFinite(sum)
      || r.x + r.width < 0 || r.y + r.height < 0
      || r.x > slideW || r.y > slideH;
  };

  // Editor-only chrome (a Transformer's resize/rotate anchors) must never be exported.
  const insideTransformer = (n) => {
    for (let p = n.getParent && n.getParent(); p; p = p.getParent && p.getParent()) {
      if (p.className === "Transformer") return true;
    }
    return false;
  };

  // Last line of defence: any generated shape whose geometry is not a sane 32-bit EMU value (or lies
  // absurdly far outside the page) would make PowerPoint reject the whole file as corrupt.
  const geometrySane = (xmlPart) => {
    const limit = Math.max(EMU_W, EMU_H) * 4;
    const re = /<a:(?:off\s+x|ext\s+cx)="(-?\d+)"\s+(?:y|cy)="(-?\d+)"/g;
    let m;
    while ((m = re.exec(xmlPart)) !== null) {
      if (Math.abs(Number(m[1])) > limit || Math.abs(Number(m[2])) > limit) return false;
    }
    return true;
  };

  const pushIfSane = (part) => { if (geometrySane(part)) xmlParts.push(part); };

  for (const node of allNodes) {

    if (!node.isVisible()) continue;
    if (insideTransformer(node)) continue;

    const type = node.className;

    let rasterTarget = node;
    const owner = flattenedOwner(node);
    if (owner) {
      // Inside a flattened group: only the first raster descendant emits the group's single picture.
      if (emittedGroups.has(owner) || !RASTER_TYPES.has(type)) continue;
      emittedGroups.add(owner);
      if (isOffSlide(owner)) continue;
      rasterTarget = owner;
    } else if (isOffSlide(node)) {
      continue;
    }

    id++;

    if (type === "Text") {
      pushIfSane(buildText(node, slideW, slideH, id, EMU_W, EMU_H, grayscale));
    }
    else if (type === "Rect") {
      pushIfSane(buildRect(node, slideW, slideH, id, EMU_W, EMU_H, grayscale));
    }
    else if (type === "Circle" || type === "Ellipse") {
      pushIfSane(buildEllipse(node, slideW, slideH, id, EMU_W, EMU_H, grayscale));
    }
    else if (
      type === "Image" ||
      type === "Path" ||
      type === "Shape" ||
      type === "RegularPolygon" ||
      type === "Star" ||
      type === "Wedge" ||
      type === "Arc"
    ) {
      const bytesAsBase64 = await konvaNodeToPng(rasterTarget, grayscale, pixelRatio);

      mediaCounter++;
      const rId = `rId${mediaCounter + 1}`;
      const name = `image${mediaCounter}.png`;

      mediaFiles.push({ name, bytesAsBase64, rId });
      const imgXml = buildImage(rasterTarget, slideW, slideH, id, rId, EMU_W, EMU_H);
      if (geometrySane(imgXml)) xmlParts.push(imgXml);
    }
    else if (type === "Arrow") {
      pushIfSane(buildArrow(node, slideW, slideH, id, EMU_W, EMU_H, grayscale));
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld
 xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
 <p:cSld name="${xmlEsc(title)}">
   <p:spTree>
     <p:nvGrpSpPr>
       <p:cNvPr id="1" name=""/>
       <p:cNvGrpSpPr/>
       <p:nvPr/>
     </p:nvGrpSpPr>
     <p:grpSpPr>
       <a:xfrm>
         <a:off x="0" y="0"/>
         <a:ext cx="${EMU_W}" cy="${EMU_H}"/>
       </a:xfrm>
     </p:grpSpPr>
     ${xmlParts.join("\n")}
   </p:spTree>
 </p:cSld>
</p:sld>`;

  return { xml, mediaFiles };
};

export const pptxEditableSlideRels = (mediaFiles = []) => {
  const imageRels = mediaFiles.map(({ name, rId }) =>
    `  <Relationship Id="${rId}"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image"
    Target="../media/${name}"/>`
  ).join("\n");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout"
    Target="../slideLayouts/slideLayout1.xml"/>
${imageRels}
</Relationships>`;
};