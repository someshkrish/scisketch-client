import { TiPlus } from "react-icons/ti";

export default function SlidesInfo({ current, total, onAdd, showRuler }) {
    return (
        <div
            className={`fixed ${showRuler ? "top-6" : "top-3"} right-6 flex items-center 
                       bg-white/70 backdrop-blur-md shadow-[0_0_12px_0_rgba(0,0,0,0.15)]
                       rounded-xl px-4 py-1.5 space-x-4 z-40`}
        >
            {/* Slides count */}
            <div
                className="px-3 py-1 text-sm font-medium rounded-xl shadow-sm border"
                style={{
                    color: "#2ACC8B",
                    backgroundColor: "#EBFFF7",
                    borderColor: "#2ACC8B",
                }}
            >
                Slides {current}/{total}
            </div>

            {/* <div className="h-5 border-l border-gray-300"></div> */}

            {/* Add new slide */}
            <button
                onClick={onAdd}
                className="p-1 hover:bg-gray-100 rounded-full"
            >
                <TiPlus size={20} />
            </button>
        </div>
    );
}