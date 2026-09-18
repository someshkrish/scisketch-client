import React, { useState } from 'react';
import { X, Type } from 'lucide-react';
import { useI18n } from '@/features/i18n';

export const TextPanel = ({
    isOpen,
    isClosing = false,
    onAddText,
    onClose,
}) => {
    const { t } = useI18n();
    const [textInput, setTextInput] = useState('');
    const [fontSize, setFontSize] = useState(16);
    const [fontFamily, setFontFamily] = useState('Arial');
    const [fontColor, setFontColor] = useState('#000000');
    const [fontStyle, setFontStyle] = useState('normal'); // normal, bold, italic, bold-italic

    const fontFamilies = ['Arial', 'Times New Roman', 'Courier New', 'Georgia', 'Verdana', 'Comic Sans MS'];
    const fontSizes = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48];

    const handleAddText = () => {
        if (!textInput.trim()) {
            alert(t('sketch.textPanel.enterSomeTextAlert'));
            return;
        }

        // Build fontStyle string from fontStyle state
        let computedFontStyle = '';
        if (fontStyle === 'bold') computedFontStyle = 'bold';
        else if (fontStyle === 'italic') computedFontStyle = 'italic';
        else if (fontStyle === 'bold-italic') computedFontStyle = 'bold italic';

        // Generate unique ID for the text node
        const id = `text-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

        const textNode = {
            id,
            type: 'text',
            text: textInput,
            x: 100,
            y: 100,
            fontSize,
            fontFamily,
            fill: fontColor,
            fontStyle: computedFontStyle || 'normal',
            width: 200,
            align: 'left',
            vAlign: 'top',
            opacity: 1,
            lineSpacing: 1.15,
            letterSpacing: 0,
            curve: "None",
            curveAmount: 0,
            bgFill: "transparent",
            bgCornerRadius: 0,
            bgPadding: 0,
            bgStroke: "transparent",
            bgStrokeWidth: 0,
            listStyle: "none",
            indent: 0,
            textShadow: { enabled: false, color: "#000000", x: 2, y: 2 }
        };

        onAddText(textNode);
        setTextInput('');
        setFontSize(16);
        setFontFamily('Arial');
        setFontColor('#000000');
        setFontStyle('normal');
        onClose();
    };

    if (!isOpen) return null;

    return (
        <>
        <div className={`${isClosing ? 'panel-pop-out pointer-events-none' : 'panel-pop-in'} absolute left-20 top-1/2 z-30 flex h-auto w-80 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white/95 shadow-xl backdrop-blur-xl`}>
            <div className="panel-section panel-delay-1 flex items-center justify-between border-b border-gray-200 p-3">
                <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                    <Type size={18} />
                    {t('sketch.textPanel.addText')}
                </h2>
                <button
                    onClick={onClose}
                    className="rounded p-1 text-gray-500 transition-colors hover:bg-gray-100"
                >
                    <X size={18} />
                </button>
            </div>

            <div className="panel-section panel-delay-2 space-y-3 border-b border-gray-200 p-3">
                {/* Text Input */}
                <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">{t('poster.textSettings.text')}</label>
                    <textarea
                        value={textInput}
                        onChange={(e) => setTextInput(e.target.value)}
                        placeholder={t('sketch.textPanel.enterTextPlaceholder')}
                        className="w-full rounded-md border border-gray-200 p-2 text-sm text-gray-700 outline-none focus:border-emerald-300 focus:ring-2 focus:ring-emerald-100 resize-none"
                        rows={3}
                    />
                </div>

                {/* Font Size */}
                <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">{t('sketch.textPanel.fontSize')}</label>
                    <select
                        value={fontSize}
                        onChange={(e) => setFontSize(Number(e.target.value))}
                        className="w-full rounded-md border border-gray-200 px-3 py-1.5 text-sm text-gray-700 outline-none focus:border-emerald-300 focus:ring-2 focus:ring-emerald-100"
                    >
                        {fontSizes.map((size) => (
                            <option key={size} value={size}>
                                {size}px
                            </option>
                        ))}
                    </select>
                </div>

                {/* Font Family */}
                <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">{t('poster.textSettings.font')}</label>
                    <select
                        value={fontFamily}
                        onChange={(e) => setFontFamily(e.target.value)}
                        className="w-full rounded-md border border-gray-200 px-3 py-1.5 text-sm text-gray-700 outline-none focus:border-emerald-300 focus:ring-2 focus:ring-emerald-100"
                    >
                        {fontFamilies.map((font) => (
                            <option key={font} value={font}>
                                {font}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Font Style */}
                <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">{t('editPanel.textPanel.style')}</label>
                    <div className="flex gap-2">
                        {[
                            { id: 'normal', labelKey: 'graph.editPanel.normal' },
                            { id: 'bold', labelKey: 'graph.editPanel.bold' },
                            { id: 'italic', labelKey: 'graph.editPanel.italic' },
                            { id: 'bold-italic', labelKey: 'sketch.textPanel.boldItalic' },
                        ].map((style) => (
                            <button
                                key={style.id}
                                onClick={() => setFontStyle(style.id)}
                                className={`flex-1 rounded-md border px-2 py-1 text-xs font-medium transition-all ${
                                    fontStyle === style.id
                                        ? 'border-emerald-700 bg-emerald-700 text-white'
                                        : 'border-gray-200 text-gray-600 hover:bg-gray-100'
                                }`}
                            >
                                {t(style.labelKey)}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Font Color */}
                <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">{t('editPanel.textPanel.color')}</label>
                    <div className="flex gap-2 items-center">
                        <input
                            type="color"
                            value={fontColor}
                            onChange={(e) => setFontColor(e.target.value)}
                            className="w-12 h-10 rounded-md border border-gray-200 cursor-pointer"
                        />
                        <input
                            type="text"
                            value={fontColor}
                            onChange={(e) => setFontColor(e.target.value)}
                            className="flex-1 rounded-md border border-gray-200 px-2 py-1.5 text-xs text-gray-700 outline-none focus:border-emerald-300 focus:ring-2 focus:ring-emerald-100"
                            placeholder="#000000"
                        />
                    </div>
                </div>

                {/* Preview */}
                {textInput && (
                    <div className="mt-2 p-2 bg-gray-50 rounded-md border border-gray-200">
                        <p className="text-xs text-gray-600 mb-1">{t('sketch.textPanel.previewLabel')}</p>
                        <div
                            style={{
                                fontSize: `${fontSize}px`,
                                fontFamily,
                                color: fontColor,
                                fontWeight: fontStyle === 'bold' || fontStyle === 'bold-italic' ? 'bold' : 'normal',
                                fontStyle: fontStyle === 'italic' || fontStyle === 'bold-italic' ? 'italic' : 'normal',
                                wordWrap: 'break-word',
                            }}
                        >
                            {textInput}
                        </div>
                    </div>
                )}
            </div>

            {/* Add Button */}
            <div className="panel-section panel-delay-3 flex gap-2 p-3">
                <button
                    onClick={handleAddText}
                    className="flex-1 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800"
                >
                    {t('sketch.textPanel.addText')}
                </button>
                <button
                    onClick={onClose}
                    className="flex-1 rounded-md border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
                >
                    {t('common.cancel')}
                </button>
            </div>
        </div>
        </>
    );
};

export default TextPanel;





