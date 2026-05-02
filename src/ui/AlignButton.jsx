import React from 'react';

export function AlignButton({ icon: Icon, label, active, onClick }) {
    return (
        <button 
            onClick={onClick}
            className={`
                flex-1 flex items-center justify-center h-7 rounded-md transition-all
                ${active ? 'bg-white text-[#2D4A3E] shadow-sm' : 'text-gray-400 hover:text-gray-600'}
            `}
        >
            {Icon ? <Icon size={14} strokeWidth={2.5} /> : <span className="font-bold text-xs">{label}</span>}
        </button>
    );
}
