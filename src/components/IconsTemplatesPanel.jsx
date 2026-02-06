import { useState, useMemo, useEffect, useRef } from "react";
import { Search, X, Star, Loader2 } from "lucide-react";

// Load all SVGs lazily (default behavior of import.meta.glob without eager: true)
const iconLoaders = import.meta.glob('./icons/**/*.svg', { query: '?url', import: 'default' });

const IconItem = ({ icon, onClick, onDragStart }) => {
    const [src, setSrc] = useState(null);
    const [isVisible, setIsVisible] = useState(false);
    const elementRef = useRef(null);

    useEffect(() => {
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
    }, []);

    useEffect(() => {
        let mounted = true;
        if (isVisible && !src) {
            const load = icon.loader;
            if (typeof load === 'function') {
                load()
                    .then((url) => {
                        if (mounted) setSrc(url);
                    })
                    .catch(err => console.error("Failed to load icon", icon.name, err));
            } else {
                 setSrc(load);
            }
        }
        return () => { mounted = false; };
    }, [isVisible, icon, src]);

    return (
        <div
            ref={elementRef}
            className={`aspect-square border border-gray-200 rounded-md
                     hover:border-teal-300 hover:shadow-md cursor-pointer
                     transition-all duration-150 bg-white flex flex-col items-center justify-center p-2 group relative
                     ${!src ? 'bg-gray-50' : ''}`}
            onClick={() => src && onClick(src)}
            draggable={!!src}
            onDragStart={(e) => src && onDragStart(e, src)}
            title={icon.name}
        >
            {src ? (
                <img 
                    src={src} 
                    alt={icon.name} 
                    className="w-full h-full object-contain opacity-80 group-hover:opacity-100 transition-opacity"
                    loading="lazy"
                />
            ) : (
                isVisible && <Loader2 className="w-4 h-4 text-gray-400 animate-spin" />
            )}
        </div>
    );
};

const IconsTemplatesPanel = ({ isOpen, onClose, onAddShape }) => {
    const [activeTab, setActiveTab] = useState("Icons");
    const [searchTerm, setSearchTerm] = useState("");

    const tabs = ["All", "Icons", "Templates"];

    const allIcons = useMemo(() => {
        return Object.keys(iconLoaders).map((path) => {
            const name = path.split('/').pop().replace('.svg', '').replaceAll('_', ' ');
            return {
                id: path,
                name,
                loader: iconLoaders[path],
                category: "Icons"
            };
        });
    }, []);

    const filteredItems = useMemo(() => {
        let items = allIcons;
        
        if (activeTab === "Templates") {
            items = []; 
        } else if (activeTab === "Icons") {
            items = allIcons;
        }
        
        if (searchTerm) {
            items = items.filter(item => 
                item.name.toLowerCase().includes(searchTerm.toLowerCase())
            );
        }
        return items;
    }, [activeTab, searchTerm, allIcons]);

    const handleIconClick = (url) => {
        if (!onAddShape) return;
        
        const shape = {
            id: `icon-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            type: 'image',
            x: 100 + Math.random() * 50, // Slight offset so they don't stack perfectly
            y: 100 + Math.random() * 50,
            width: 100,
            height: 100,
            url: url,
            rotation: 0
        };
        onAddShape(shape);
    };

    const handleDragStart = (e, url) => {
        const shape = {
            id: `icon-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            type: 'image',
            x: 0, 
            y: 0,
            width: 100,
            height: 100,
            url: url,
            rotation: 0
        };
        e.dataTransfer.setData("application/json", JSON.stringify(shape));
        e.dataTransfer.effectAllowed = "copy";
    };

    if (!isOpen) return null;

    return (
        <div className="absolute left-24 top-1/2 -translate-y-1/2
                    bg-white rounded-lg shadow-xl w-80 h-[500px]
                    flex flex-col overflow-hidden border border-gray-200 z-30">
            {/* Header */}
            <div className="flex justify-between items-center p-3 border-b border-gray-200">
                <h2 className="text-sm font-semibold text-gray-900">
                    Icons and Templates
                </h2>
                <button
                    onClick={onClose}
                    className="p-1 hover:bg-gray-100 rounded transition-colors"
                >
                    <X size={18} className="text-gray-500" />
                </button>
            </div>

            {/* Search Bar */}
            <div className="p-3 border-b border-gray-200">
                <div className="relative">
                    <Search
                        size={16}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                        type="text"
                        placeholder="Search icons..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-3 py-1.5 border border-gray-200 rounded-md
                       focus:outline-none focus:ring-2 focus:ring-teal-500
                       focus:border-transparent text-sm"
                    />
                </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center space-x-1 p-3 border-b border-gray-200">
                <button className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
                    <Star size={16} />
                </button>
                {tabs.map((tab) => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                            activeTab === tab
                                ? "bg-teal-100 text-teal-700 border border-teal-200"
                                : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
                        }`}
                    >
                        {tab}
                    </button>
                ))}
            </div>

            {/* Grid */}
            <div className="flex-1 p-3 overflow-y-auto bg-gray-50">
                <div className="grid grid-cols-3 gap-2">
                    {filteredItems.map((icon) => (
                        <IconItem 
                            key={icon.id}
                            icon={icon}
                            onClick={handleIconClick}
                            onDragStart={handleDragStart}
                        />
                    ))}
                    
                    {filteredItems.length === 0 && (
                        <div className="col-span-3 text-center text-gray-400 text-xs py-10">
                            No icons found
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default IconsTemplatesPanel;
