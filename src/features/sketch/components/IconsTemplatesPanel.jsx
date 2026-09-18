import { useState, useMemo, useEffect, useRef } from "react";
import { Search, X, Star, Loader2, Puzzle } from "lucide-react";
import { SHAPES_DATA, LINES_DATA } from "@/data/shapesAndLines";
import { tw } from '@/theme/colors';
import { useFavorites } from '@/utils/useFavorites';
import { svgStringToPathDescriptors } from '@/utils/PathGeometry';
import { iconArtifactToSvgString, extractPartArtifact } from '@/utils';
import { fetchPublishedIcons, fetchIconTaxonomy } from '@/services';
import { useI18n } from '@/features/i18n';

// Phase 8e -- turn a parsed SVG import ({ descriptors, width, height } from
// svgStringToPathDescriptors) into the shape object addNodeToSceneGraph
// expects: a single 'path' shape when the source has one drawable element,
// or a 'group' shape with 'path' children (addNodeToSceneGraph's new
// children-array support) when it has several -- one real scene-graph node
// per icon region, individually selectable/editable, rendered as vectors
// instead of the old rasterize-to-data-URL path (the C9 blur bug).
export const buildSvgImportShape = (baseShape, svgImport) => {
  const { descriptors, width, height } = svgImport;
  if (!descriptors || !descriptors.length) return null;

  if (descriptors.length === 1) {
    const { segments, closed, pathData, fill, stroke, strokeWidth, opacity } = descriptors[0];
    return { ...baseShape, type: 'path', width, height, segments, closed, pathData, fill, stroke, strokeWidth, opacity };
  }

  return {
    ...baseShape,
    type: 'group',
    width,
    height,
    children: descriptors.map((desc, i) => ({
      id: `${baseShape.id}-path-${i}`,
      type: 'path',
      x: 0,
      y: 0,
      segments: desc.segments,
      closed: desc.closed,
      pathData: desc.pathData,
      fill: desc.fill,
      stroke: desc.stroke,
      strokeWidth: desc.strokeWidth,
      opacity: desc.opacity,
    })),
  };
};

// Load all SVGs using Webpack's require.context (replaces Vite's import.meta.glob)
const svgContext = require.context('./Assets/Assets', true, /\.svg$/);
const iconLoaders = {};
svgContext.keys().forEach((key) => {
    const fullPath = `./Assets/Assets${key.slice(1)}`;
    iconLoaders[fullPath] = () => Promise.resolve(svgContext(key));
});

// Phase 3e -- published icons (raw SVG or a Phase 9f JSON artifact) are
// fetched on demand and normalised to an SVG data: URL, so AssetItem's
// existing fetch(src) -> svgStringToPathDescriptors effect (built for the
// bundled SVGs above) handles them completely unchanged. A data: URL is
// also safe to persist directly in the scene graph if placement ever falls
// through to the raster-image fallback -- unlike a blob: URL, it survives
// a save/reload since it carries the content inline rather than a runtime
// object reference.
// Phase 11g -- the raw fetch is memoised per fileId (module-level, so it
// survives across every AssetItem instance) rather than each function
// fetching independently: an icon with N parts otherwise issues N+1
// identical /api/s3/download/{fileId} requests -- one per part tile, plus
// one for the icon's own tile -- every time the panel opens.
const iconBytesCache = new Map();
function fetchIconBytes(fileId) {
    if (!iconBytesCache.has(fileId)) {
        iconBytesCache.set(fileId, (async () => {
            const res = await fetch(`/api/s3/download/${fileId}`);
            if (!res.ok) throw new Error(`Could not load published icon (${res.status})`);
            const contentType = res.headers.get('content-type') || '';
            const text = await res.text();
            return { contentType, text };
        })());
    }
    return iconBytesCache.get(fileId);
}

async function loadPublishedIconSrc(fileId, knownContentType) {
    const { contentType, text } = await fetchIconBytes(fileId);
    const effectiveType = contentType || knownContentType || '';
    const svgText = effectiveType.includes('json') ? iconArtifactToSvgString(JSON.parse(text)) : text;
    return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgText)))}`;
}

// Phase 11g -- a part (marked in 11f, indexed at publish) is extracted
// from its parent icon's own JSON artifact and rendered independently.
// Shares fetchIconBytes' cache with the parent icon's own tile.
async function loadPublishedPartSrc(fileId, knownContentType, nodeId) {
    const { contentType, text } = await fetchIconBytes(fileId);
    const effectiveType = contentType || knownContentType || '';
    if (!effectiveType.includes('json')) {
        throw new Error('Cannot extract a part from a non-artifact icon');
    }
    const partArtifact = extractPartArtifact(JSON.parse(text), nodeId);
    if (!partArtifact) throw new Error('Part not found in parent artifact');
    const svgText = iconArtifactToSvgString(partArtifact);
    return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgText)))}`;
}

const getFavoritePreview = (config) => {
    if (config.type === 'image' || config.type === 'img') return null;
    const fill = typeof config.fill === 'string' ? config.fill : '#e5e7eb';
    const stroke = config.stroke || 'transparent';
    const strokeWidth = config.strokeWidth || 0;
    return (
        <svg width="40" height="40" viewBox="0 0 40 40">
            {config.type === 'rect' || config.type === 'rectangle' ? (
                <rect x="5" y="10" width="30" height="20" fill={fill} stroke={stroke} strokeWidth={strokeWidth} rx={config.cornerRadius || 0} />
            ) : config.type === 'circle' || config.type === 'ellipse' ? (
                <circle cx="20" cy="20" r="15" fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
            ) : config.type === 'line' || config.type === 'arrow' ? (
                <line x1="5" y1="35" x2="35" y2="5" stroke={stroke !== 'transparent' ? stroke : fill} strokeWidth={Math.max(2, strokeWidth)} />
            ) : (
                <rect x="10" y="10" width="20" height="20" fill={fill} stroke={stroke} strokeWidth={strokeWidth} rx="4" />
            )}
        </svg>
    );
};

const AssetItem = ({ item, onClick, onDragStart }) => {
    const { t } = useI18n();
    const [src, setSrc] = useState(item.url || null);
    const [isVisible, setIsVisible] = useState(false);
    const [svgImport, setSvgImport] = useState(null);
    const elementRef = useRef(null);

    // Only set up observer if we need to load something
    useEffect(() => {
        if (!item.loader) return;

        const observer = new IntersectionObserver((entries) => {
            const entry = entries[0];
            if (entry.isIntersecting) {
                setIsVisible(true);
                observer.disconnect();
            }
        }, { rootMargin: '100px' });

        if (elementRef.current) {
            observer.observe(elementRef.current);
        }

        return () => observer.disconnect();
    }, [item.loader]);

    useEffect(() => {
        let mounted = true;
        // If it's an icon with a loader, load it when visible
        if (item.loader && isVisible && !src) {
            const load = item.loader;
            if (typeof load === 'function') {
                load()
                    .then((url) => {
                        if (mounted) setSrc(url);
                    })
                    .catch(err => console.error("Failed to load icon", item.name, err));
            } else {
                setSrc(load);
            }
        }
        return () => { mounted = false; };
    }, [isVisible, item, src]);

    // Update src if item.url changes (e.g. favorite image updates)
    useEffect(() => {
        if (item.url && !item.loader) {
            setSrc(item.url);
        }
    }, [item.url, item.loader]);

    // Phase 8e -- icon-library items (item.loader) are all SVGs (require.context's
    // own regex only matches .svg). Eagerly fetch+parse into path descriptors
    // once loaded, so drag (which can't await mid-dragstart) has real geometry
    // ready synchronously; handleItemClick still has its own on-demand fallback
    // for the rare case a click lands before this finishes.
    useEffect(() => {
        let mounted = true;
        if (item.loader && src && !svgImport) {
            fetch(src)
                .then((r) => r.text())
                .then((svgText) => {
                    if (!mounted) return;
                    const parsed = svgStringToPathDescriptors(svgText);
                    if (parsed.descriptors.length) setSvgImport(parsed);
                })
                .catch((err) => console.error("Failed to parse SVG import", item.name, err));
        }
        return () => { mounted = false; };
    }, [item, src, svgImport]);

    const handleDragStart = (e) => {
        // Prepare the payload (either loaded src for icons, or config for shapes)
        if (item.loader) {
            if (src) onDragStart(e, { ...item, url: src, svgImport });
        } else {
            onDragStart(e, item);
        }
    };

    const handleClick = () => {
        if (item.loader) {
            if (src) onClick({ ...item, url: src, svgImport });
        } else {
            onClick(item);
        }
    };

    const isReady = item.preview || src;

    return (
        <div
            ref={elementRef}
            className={`aspect-square border border-gray-200 rounded-md
                     ${tw.hoverBorderPrimary} hover:shadow-md cursor-pointer
                     transition-all duration-150 bg-white flex flex-col items-center justify-center p-2 group relative
                     ${!isReady ? 'bg-gray-50' : ''}`}
            onClick={handleClick}
            draggable={!!(isReady || item?.config)}
            onDragStart={handleDragStart}
            title={item.isPart
                ? `${item.name} — part of ${item.parentName} — ${item.category}${item.subcategoryLabel ? ` / ${item.subcategoryLabel}` : ''}`
                : (item.subcategoryLabel ? `${item.name} — ${item.category} / ${item.subcategoryLabel}` : item.name)}
        >
            {item.category === 'favorites' && item.onRemoveFavorite && (
                <button
                    onClick={(e) => { e.stopPropagation(); item.onRemoveFavorite(item.id); }}
                    className="absolute top-1 right-1 p-0.5 bg-red-50 text-red-500 rounded hover:bg-red-500 hover:text-white z-10 opacity-0 group-hover:opacity-100 transition-all shadow-sm"
                    title={t('sketch.iconsPanel.removeFromFavorites')}
                >
                    <X size={12} strokeWidth={3} />
                </button>
            )}

            {/* Phase 11g -- a small corner badge distinguishes a part tile
                from a whole published icon, so a scientist can tell a
                fragment apart from a whole asset at a glance. */}
            {item.isPart && (
                <span
                    className="absolute top-1 left-1 flex items-center justify-center w-4 h-4 rounded-full bg-white/90 text-gray-500 shadow-sm z-10"
                    title={t('sketch.iconsPanel.partOf', { name: item.parentName })}
                >
                    <Puzzle size={10} />
                </span>
            )}

            {item.preview ? (
                <div className="w-full h-full flex items-center justify-center text-gray-600 transition-transform group-hover:scale-110">
                    {item.preview}
                </div>
            ) : src ? (
                <img
                    src={src}
                    alt={item.name}
                    className="w-full h-full object-contain opacity-80 group-hover:opacity-100 transition-opacity"
                    loading="lazy"
                />
            ) : (
                item.loader && isVisible && <Loader2 className="w-4 h-4 text-gray-400 animate-spin" />
            )}
            <span className="text-[10px] text-gray-500 mt-1 truncate w-full text-center hidden group-hover:block absolute bottom-1 bg-white/90 px-1 rounded shadow-sm z-10">
                {item.name}
            </span>
        </div>
    );
};

const IconsTemplatesPanel = ({ isOpen, isClosing = false, onClose, onAddShape, category = 'icons' }) => {
    const { t } = useI18n();
    const [activeTab, setActiveTab] = useState("All");
    const [searchTerm, setSearchTerm] = useState("");

    const bundledIcons = useMemo(() => {
        return Object.keys(iconLoaders).map((path) => {
            // Check for path separator (usually forward slash in Vite glob results)
            const parts = path.split(/[/\\]/);
            // Expecting ./Assets/Assets/CategoryName/...
            // parts[0] = '.', parts[1] = 'Assets', parts[2] = 'Assets', parts[3] = Category

            // Adjust index if needed based on actual path structure.
            // If path starts with ., index 3 is category.
            const itemCategory = parts.length > 3 ? parts[3] : "Icons";

            const name = parts[parts.length - 1].replace('.svg', '').replaceAll('_', ' ');
            return {
                id: path,
                name,
                loader: iconLoaders[path],
                category: itemCategory
            };
        });
    }, []);

    // Phase 11e -- backend-served taxonomy (category/subcategory display
    // names), so published icons show real names ("Cell Biology") instead
    // of raw slugs ("cell"), and so category tabs can OR-match a secondary
    // tag against the taxonomy's own category identity.
    const [taxonomy, setTaxonomy] = useState([]);
    useEffect(() => {
        let mounted = true;
        fetchIconTaxonomy()
            .then((data) => { if (mounted) setTaxonomy(data); })
            .catch((err) => console.error('Failed to load icon taxonomy', err));
        return () => { mounted = false; };
    }, []);

    const categoryNameBySlug = useMemo(() => {
        const map = {};
        taxonomy.forEach(c => { map[c.slug] = c.name; });
        return map;
    }, [taxonomy]);

    const subcategoryNameBySlug = useMemo(() => {
        const map = {};
        taxonomy.forEach(c => (c.subcategories || []).forEach(s => { map[`${c.slug}:${s.slug}`] = s.name; }));
        return map;
    }, [taxonomy]);

    // Phase 3e -- icons published by an admin (Phase 3), fetched once and
    // merged in alongside the bundled set so they share the exact same
    // tabs/search/click/drag machinery below rather than a parallel UI.
    const [rawPublishedIcons, setRawPublishedIcons] = useState([]);
    useEffect(() => {
        let mounted = true;
        fetchPublishedIcons()
            .then((icons) => { if (mounted) setRawPublishedIcons(icons); })
            .catch((err) => console.error('Failed to load published icons', err));
        return () => { mounted = false; };
    }, []);

    // Phase 11e -- category/subcategory resolved to real display names
    // (falling back to the raw value for a legacy icon with no taxonomy
    // match, same as before); each icon also carries secondaryCategories
    // (display names, from its secondary tags) so tab filtering below can
    // OR-match: an icon shows under its primary category tab AND every
    // secondary tag's category tab (§4's actual requirement, not just
    // primary-category grouping).
    const publishedIcons = useMemo(() => rawPublishedIcons.map((icon) => {
        const category = categoryNameBySlug[icon.category] || icon.category || 'Published by SciSketch';
        const subcategoryLabel = icon.subcategory
            ? (subcategoryNameBySlug[`${icon.category}:${icon.subcategory}`] || icon.subcategory)
            : null;
        const secondaryCategories = (icon.tags || [])
            .map(t => categoryNameBySlug[t.category] || t.category)
            .filter(Boolean);
        return {
            id: `published-${icon.fileId}`,
            name: icon.name,
            category,
            subcategoryLabel,
            secondaryCategories,
            loader: () => loadPublishedIconSrc(icon.fileId, icon.contentType),
        };
    }), [rawPublishedIcons, categoryNameBySlug, subcategoryNameBySlug]);

    // Phase 11g -- each indexed part becomes its own ordinary grid item,
    // inheriting its parent icon's category/subcategoryLabel/
    // secondaryCategories verbatim -- that's what makes 11e's category
    // tabs and §4 OR-matching apply to parts with zero new filter code,
    // same argument 11e used for merging published icons into the bundled
    // machinery in the first place. parentName carries the whole-icon
    // name so a part's tile can say what it's a piece of, and so search
    // can match either the part's own name or its parent's.
    const publishedParts = useMemo(() => rawPublishedIcons.flatMap((icon) => {
        const category = categoryNameBySlug[icon.category] || icon.category || 'Published by SciSketch';
        const subcategoryLabel = icon.subcategory
            ? (subcategoryNameBySlug[`${icon.category}:${icon.subcategory}`] || icon.subcategory)
            : null;
        const secondaryCategories = (icon.tags || [])
            .map(t => categoryNameBySlug[t.category] || t.category)
            .filter(Boolean);
        return (icon.parts || []).map((part) => ({
            id: `part-${icon.fileId}-${part.nodeId}`,
            name: part.name,
            category,
            subcategoryLabel,
            secondaryCategories,
            parentName: icon.name,
            isPart: true,
            loader: () => loadPublishedPartSrc(icon.fileId, icon.contentType, part.nodeId),
        }));
    }), [rawPublishedIcons, categoryNameBySlug, subcategoryNameBySlug]);

    const allIcons = useMemo(
        () => [...bundledIcons, ...publishedIcons, ...publishedParts],
        [bundledIcons, publishedIcons, publishedParts]
    );

    const { favorites, removeFavorite } = useFavorites();

    // Dynamic tabs based on category
    const tabs = useMemo(() => {
        if (category === 'favorites') return ["All"];
        if (category === 'icons') {
            // Phase 11e -- includes secondary-tag categories too, not just
            // primaries: otherwise a category with no icon primarily in it
            // (only reachable via a secondary tag) would have no tab to
            // click, making the OR-match filter above unreachable for it.
            const cats = new Set();
            allIcons.forEach(i => {
                cats.add(i.category);
                (i.secondaryCategories || []).forEach(c => cats.add(c));
            });
            return ["All", ...[...cats].sort()];
        }
        if (category === 'shapes') return ["All", "Basic", "Flowchart", "Biology"];
        if (category === 'lines') return ["All", "Basic", "Biology"];
        return ["All"];
    }, [category, allIcons]);

    // Reset tab when category changes
    useEffect(() => {
        setActiveTab("All");
    }, [category]);

    const sourceData = useMemo(() => {
        switch (category) {
            case 'shapes': return SHAPES_DATA;
            case 'lines': return LINES_DATA;
            case 'favorites': return favorites.map(fav => ({
                ...fav,
                onRemoveFavorite: removeFavorite,
                preview: getFavoritePreview(fav.config),
                url: (fav.config.type === 'image' || fav.config.type === 'img') ? fav.config.url : undefined
            }));
            case 'icons':
            default: return allIcons;
        }
    }, [category, allIcons, favorites, removeFavorite]);

    const filteredItems = useMemo(() => {
        let items = sourceData;

        // Tab Filtering (Basic implementation)
        if (activeTab !== "All") {
            if (category === 'icons') {
                // Phase 11e -- OR-matching (§4): an icon with a secondary
                // tag appears under both its primary category and every
                // secondary tag's category, not just its primary one.
                items = items.filter(i =>
                    i.category === activeTab || (i.secondaryCategories || []).includes(activeTab));
            } else if (category === 'lines') {
                if (activeTab === "Basic") items = items.filter(i => !i.category || i.category !== 'biology');
                if (activeTab === "Biology") items = items.filter(i => i.category === 'biology');
            } else if (category === 'shapes') {
                if (activeTab === "Basic") items = items.filter(i => !i.category);
                if (activeTab === "Flowchart") items = items.filter(i => i.category === 'flowchart');
                if (activeTab === "Biology") items = items.filter(i => i.category === 'biology');
            }
        }

        // Search Filtering
        // Phase 11g -- also matches a part's parentName, so "antibody"
        // surfaces its parts and "fab region" finds the part without
        // knowing it lives inside the antibody icon -- the whole point.
        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            items = items.filter(item =>
                item.name.toLowerCase().includes(term) ||
                (item.parentName || '').toLowerCase().includes(term)
            );
        }
        return items;
    }, [activeTab, searchTerm, sourceData, category]);

    const title = category === 'icons' ? t('sketch.iconsPanel.title.icons') :
        category === 'shapes' ? t('sketch.iconsPanel.title.shapes') : t('sketch.iconsPanel.title.lines');

    const handleItemClick = async (itemPayload) => {
        if (!onAddShape) return;
        let shape = {
            id: `${category}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            x: 100 + Math.random() * 50,
            y: 100 + Math.random() * 50,
            rotation: 0,
        };
        if (itemPayload.config) {
            shape = { ...shape, ...itemPayload.config };
        } else if (itemPayload.url) {
            // Phase 8e -- parse into real vector path/group nodes instead of
            // rasterizing (the C9 blur fix). AssetItem pre-parses on load, so
            // this only re-fetches if a click lands before that finishes.
            let svgImport = itemPayload.svgImport;
            if (!svgImport && itemPayload.url.endsWith('.svg')) {
                try {
                    const response = await fetch(itemPayload.url);
                    const svgText = await response.text();
                    svgImport = svgStringToPathDescriptors(svgText);
                } catch (e) {
                    console.error('Failed to parse SVG import', e);
                }
            }
            const svgShape = svgImport && buildSvgImportShape(shape, svgImport);
            shape = svgShape || { ...shape, type: 'image', width: 100, height: 100, url: itemPayload.url };
        }
        onAddShape(shape);
        onClose();
    };

    const handleDragStart = (e, itemPayload) => {
        let shape = {
            id: `${category}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, // Temp ID
            x: 0,
            y: 0,
            rotation: 0
        };

        if (itemPayload.config) {
            shape = { ...shape, ...itemPayload.config };
        } else if (itemPayload.url) {
            // Phase 8e -- use AssetItem's eagerly-parsed vector import if it's
            // ready (dragstart can't await); rare pre-parse race falls back to
            // the old raster path rather than dropping the drag entirely.
            const svgShape = itemPayload.svgImport && buildSvgImportShape(shape, itemPayload.svgImport);
            shape = svgShape || {
                ...shape,
                type: 'image',
                width: 100,
                height: 100,
                url: itemPayload.url
            };
        }

        e.dataTransfer.setData("application/json", JSON.stringify(shape));
        e.dataTransfer.effectAllowed = "copy";

        // Custom drag image using the item's preview SVG
        try {
            const preview = itemPayload.preview;
            if (preview) {
                // Render the preview SVG to a canvas for the drag image
                const ghost = document.createElement('div');
                ghost.style.cssText = 'position:fixed;top:-200px;left:-200px;width:56px;height:56px;background:white;border:1.5px solid #6366f1;border-radius:10px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,0.12);padding:6px;';
                const { createRoot } = window.__reactRoot || {};
                // Simpler: use the element's own rendered cell as the ghost
                const cell = e.currentTarget.cloneNode(true);
                cell.style.cssText = 'width:56px;height:56px;border:2px solid #6366f1;border-radius:10px;background:white;overflow:hidden;pointer-events:none;';
                document.body.appendChild(cell);
                e.dataTransfer.setDragImage(cell, 28, 28);
                setTimeout(() => document.body.removeChild(cell), 0);
            }
        } catch (_) {}
    };

    const panelRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (panelRef.current && !panelRef.current.contains(event.target)) {
                onClose();
            }
        };

        if (isOpen) {
            document.addEventListener("mousedown", handleClickOutside);
            window.addEventListener("canvas-mousedown", onClose);
        }

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            window.removeEventListener("canvas-mousedown", onClose);
        };
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    return (
        <>
        <div className={`${isClosing ? 'panel-pop-out pointer-events-none' : 'panel-pop-in'} absolute left-20 top-1/2 -translate-y-1/2
                    bg-white/95 backdrop-blur-xl rounded-lg shadow-xl w-80 h-[500px]
                flex flex-col overflow-hidden border border-gray-200 z-30`}>
            {/* Header */}
            <div className="panel-section panel-delay-1 flex justify-between items-center p-3 border-b border-gray-200">
                <h2 className="text-sm font-semibold text-gray-900 capitalize">
                    {title}
                </h2>
                <button
                    onClick={onClose}
                    className="p-1 hover:bg-gray-100 rounded transition-colors"
                >
                    <X size={18} className="text-gray-500" />
                </button>
            </div>

            {/* Search Bar */}
            <div className="panel-section panel-delay-2 p-3 border-b border-gray-200">
                <div className="relative">
                    <Search
                        size={16}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                        type="text"
                        placeholder={t('sketch.iconsPanel.searchPlaceholder', { category })}
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-3 py-1.5 border border-gray-200 rounded-md
                       focus:outline-none focus:ring-2 ${tw.focusRingPrimary}
                       focus:border-transparent text-sm"
                    />
                </div>
            </div>

            {/* Tabs */}
            <div className="panel-section panel-delay-3 flex items-center space-x-1 p-3 border-b border-gray-200 overflow-x-auto scrollbar-hide">
                {category === 'icons' && (
                    <button className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
                        <Star size={16} />
                    </button>
                )}
                {tabs.map((tab) => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${activeTab === tab
                            ? `${tw.bgPrimary} ${tw.textSecondary} border ${tw.borderPrimary}`
                            : `text-gray-600 ${tw.hoverTextPrimary} ${tw.hoverBgSecondary} border border-transparent`
                            }`}
                    >
                        {tab}
                    </button>
                ))}
            </div>

            {/* Grid */}
            <div className="panel-section panel-delay-4 flex-1 p-3 overflow-y-auto bg-gray-50/50">
                {filteredItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400 text-sm">
                        <p>{t('sketch.iconsPanel.noItemsFound')}</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-3 gap-2">
                        {filteredItems.map((item) => (
                            <AssetItem
                                key={item.id}
                                item={item}
                                onClick={handleItemClick}
                                onDragStart={handleDragStart}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
        <style>{`
            .panel-pop-in {
                animation: panelPopIn 260ms cubic-bezier(0.22, 1, 0.36, 1);
                transform-origin: left center;
            }

            .panel-section {
                opacity: 0;
                transform: translateY(4px);
                animation: panelSectionIn 220ms ease-out forwards;
            }

            .panel-delay-1 { animation-delay: 70ms; }
            .panel-delay-2 { animation-delay: 110ms; }
            .panel-delay-3 { animation-delay: 150ms; }
            .panel-delay-4 { animation-delay: 190ms; }

            @keyframes panelPopIn {
                0% {
                    opacity: 0;
                    transform: translateY(-50%) translateX(-10px) scale(0.985);
                }
                100% {
                    opacity: 1;
                    transform: translateY(-50%) translateX(0) scale(1);
                }
            }

            @keyframes panelPopOut {
                0% {
                    opacity: 1;
                    transform: translateY(-50%) translateX(0) scale(1);
                }
                100% {
                    opacity: 0;
                    transform: translateY(-50%) translateX(-12px) scale(0.985);
                }
            }

            .panel-pop-out {
                animation: panelPopOut 220ms cubic-bezier(0.4, 0, 1, 1) forwards;
            }

            @keyframes panelSectionIn {
                0% {
                    opacity: 0;
                    transform: translateY(4px);
                }
                100% {
                    opacity: 1;
                    transform: translateY(0);
                }
            }
        `}</style>
        </>
    );
};

export default IconsTemplatesPanel;
