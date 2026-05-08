import { useState, useMemo, useEffect, useRef } from "react";
import { Search, X, Star, Loader2 } from "lucide-react";
import { SHAPES_DATA, LINES_DATA } from "@/data/shapesAndLines";
import { tw } from '@/theme/colors';

// Load all SVGs using Webpack's require.context (replaces Vite's import.meta.glob)
const svgContext = require.context('./Assets/Assets', true, /\.svg$/);
const iconLoaders = {};
svgContext.keys().forEach((key) => {
    // key looks like "./CategoryName/file.svg"
    // Map to match Vite's glob format: "./Assets/Assets/CategoryName/file.svg"
    const fullPath = `./Assets/Assets${key.slice(1)}`;
    iconLoaders[fullPath] = () => Promise.resolve(svgContext(key));
});

const AssetItem = ({ item, onClick, onDragStart }) => {
    const [src, setSrc] = useState(null);
    const [isVisible, setIsVisible] = useState(false);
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

    const handleDragStart = (e) => {
        // Prepare the payload (either loaded src for icons, or config for shapes)
        if (item.loader) {
            if (src) onDragStart(e, { ...item, url: src });
        } else {
            onDragStart(e, item);
        }
    };

    const handleClick = () => {
         if (item.loader) {
             if (src) onClick({ ...item, url: src });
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
            draggable={!!isReady}
            onDragStart={handleDragStart}
            title={item.name}
        >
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
            <span className="text-[10px] text-gray-500 mt-1 truncate w-full text-center hidden group-hover:block absolute bottom-1 bg-white/90 px-1 rounded shadow-sm">
                {item.name}
            </span>
        </div>
    );
};

const IconsTemplatesPanel = ({ isOpen, isClosing = false, onClose, onAddShape, category = 'icons' }) => {
    const [activeTab, setActiveTab] = useState("All");
    const [searchTerm, setSearchTerm] = useState("");

    const allIcons = useMemo(() => {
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

    // Dynamic tabs based on category
    const tabs = useMemo(() => {
        if (category === 'icons') {
             // Extract unique categories from allIcons
             const cats = [...new Set(allIcons.map(i => i.category))];
             cats.sort();
             // Put "Icons" (default fallback) at the end if it exists? Or just alphabetical.
             return ["All", ...cats];
        }
        if (category === 'shapes') return ["All"];
        if (category === 'lines') return ["All", "Arrows", "Simple"];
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
            case 'icons': 
            default: return allIcons;
        }
    }, [category, allIcons]);

    const filteredItems = useMemo(() => {
        let items = sourceData;
        
        // Tab Filtering (Basic implementation)
        if (activeTab !== "All") {
            if (category === 'icons') {
                 items = items.filter(i => i.category === activeTab);
            } else if (category === 'lines') {
                 if (activeTab === "Arrows") items = items.filter(i => i.type === 'arrow');
                 if (activeTab === "Simple") items = items.filter(i => i.type === 'line' && i.name !== 'Arrow');
            }
        }
        
        // Search Filtering
        if (searchTerm) {
            items = items.filter(item => 
                item.name.toLowerCase().includes(searchTerm.toLowerCase())
            );
        }
        return items;
    }, [activeTab, searchTerm, sourceData, category]);

    const title = category === 'icons' ? 'Icons and Templates' : 
                  category === 'shapes' ? 'Shapes' : 'Lines';

    const handleItemClick = (itemPayload) => {
        if (!onAddShape) return;
        
        let shape = {
            id: `${category}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            x: 100 + Math.random() * 50,
            y: 100 + Math.random() * 50,
            rotation: 0,
        };

        if (itemPayload.config) {
            // Shape or Line
            shape = { ...shape, ...itemPayload.config };
        } else if (itemPayload.url) {
            // Icon
            shape = {
                ...shape,
                type: 'image',
                width: 100,
                height: 100,
                url: itemPayload.url
            };
        }

        onAddShape(shape);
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
            shape = {
                ...shape,
                type: 'image',
                width: 100,
                height: 100,
                url: itemPayload.url
            };
        }

        e.dataTransfer.setData("application/json", JSON.stringify(shape));
        e.dataTransfer.effectAllowed = "copy";
    };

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
                        placeholder={`Search ${category}...`}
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
                        className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                            activeTab === tab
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
                        <p>No items found</p>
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
