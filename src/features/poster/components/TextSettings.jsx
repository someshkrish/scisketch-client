import React from 'react';
import { 
    AlignCenter, 
    AlignLeft, 
    AlignRight, 
    AlignJustify,
    AlignStartVertical,
    AlignCenterVertical,
    AlignEndVertical,
    Bold,
    Italic,
    Underline,
    List,
    ListOrdered,
    Outdent,
    Indent,
} from 'lucide-react';
import { ColorPickerMenu, NumericInput, CustomDropdown, AlignButton } from '@/components/ui';
import { DPI } from '@/features/poster/posterConstants';
import { useI18n } from '@/features/i18n';

const FONT_FAMILIES = [
    { label: 'Roboto', value: 'Roboto' },
    { label: 'Inter', value: 'Inter' },
    { label: 'Outfit', value: 'Outfit' },
    { label: 'Helvetica', value: 'Helvetica' },
];

const LINE_SPACING_KEYS = [
    { labelKey: 'poster.textSettings.lineSpacingSingle', value: 1 },
    { label: '1.15', value: 1.15 },
    { label: '1.5', value: 1.5 },
    { labelKey: 'poster.textSettings.lineSpacingDouble', value: 2 },
];

const TextSettings = ({ properties, onUpdate }) => {
    const { t } = useI18n();
    const LINE_SPACINGS = LINE_SPACING_KEYS.map(s => ({ value: s.value, label: s.labelKey ? t(s.labelKey) : s.label }));
    const {
        fontFamily = 'Roboto',
        fontSize = 30,
        textColor = '#000000',
        backgroundFill = 'transparent',
        lineHeight = 1,
        textAlign = 'left',
        verticalAlign = 'top',
        fontWeight = 'normal',
        fontStyle = 'normal',
        textDecoration = 'none',
        listStyle = 'none',
        paddingLeft = 10,
        paddingRight = 10,
        paddingTop = 10,
        paddingBottom = 10
    } = properties || {};

    const toggleDecoration = (type) => {
        if (type === 'bold') {
            onUpdate({ fontWeight: fontWeight === 'bold' ? 'normal' : 'bold' });
        } else if (type === 'italic') {
            onUpdate({ fontStyle: fontStyle === 'italic' ? 'normal' : 'italic' });
        } else if (type === 'underline') {
            onUpdate({ textDecoration: textDecoration === 'underline' ? 'none' : 'underline' });
        }
    };

    return (
        <div className="flex flex-col gap-4">
            <span className="text-[12px] font-bold text-gray-800">{t('poster.textSettings.text')}</span>

            <div className="flex flex-col gap-3">
                {/* Font Family */}
                <div className="flex items-center gap-3">
                    <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.textSettings.font')}</span>
                    <div className="flex-1">
                        <CustomDropdown 
                            options={FONT_FAMILIES}
                            value={fontFamily}
                            onChange={(v) => onUpdate({ fontFamily: v })}
                            fullWidth={true}
                        />
                    </div>
                </div>

                {/* Font Size */}
                <div className="flex items-center gap-3">
                    <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.textSettings.size')}</span>
                    <div className="flex-1 flex justify-end">
                        <NumericInput 
                            value={fontSize}
                            onChange={(v) => onUpdate({ fontSize: v })}
                            min={8}
                            max={200}
                        />
                    </div>
                </div>

                {/* Text Color */}
                <div className="flex items-center gap-3">
                    <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.textSettings.color')}</span>
                    <div className="flex-1 flex justify-end">
                        <PropertyColorPicker 
                            color={textColor}
                            onChange={(c) => onUpdate({ textColor: c })}
                        />
                    </div>
                </div>

                {/* Line Spacing */}
                <div className="flex items-center gap-3">
                    <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.textSettings.lineSpacing')}</span>
                    <div className="flex-1">
                        <CustomDropdown 
                            options={LINE_SPACINGS}
                            value={lineHeight}
                            onChange={(v) => onUpdate({ lineHeight: v })}
                            fullWidth={true}
                        />
                    </div>
                </div>

                {/* Horizontal Alignment */}
                <div className="flex items-center gap-3">
                    <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.textSettings.hAlign')}</span>
                    <div className="flex-1 flex bg-gray-100/50 p-0.5 rounded-lg">
                        <AlignButton 
                            icon={AlignLeft} 
                            active={textAlign === 'left'} 
                            onClick={() => onUpdate({ textAlign: 'left' })} 
                        />
                        <AlignButton 
                            icon={AlignCenter} 
                            active={textAlign === 'center'} 
                            onClick={() => onUpdate({ textAlign: 'center' })} 
                        />
                        <AlignButton 
                            icon={AlignRight} 
                            active={textAlign === 'right'} 
                            onClick={() => onUpdate({ textAlign: 'right' })} 
                        />
                        <AlignButton 
                            icon={AlignJustify} 
                            active={textAlign === 'justify'} 
                            onClick={() => onUpdate({ textAlign: 'justify' })} 
                        />
                    </div>
                </div>

                {/* Vertical Alignment */}
                <div className="flex items-center gap-3">
                    <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.textSettings.vAlign')}</span>
                    <div className="flex-1 flex bg-gray-100/50 p-0.5 rounded-lg">
                        <AlignButton 
                            icon={AlignStartVertical} 
                            active={verticalAlign === 'top'} 
                            onClick={() => onUpdate({ verticalAlign: 'top' })} 
                        />
                        <AlignButton 
                            icon={AlignCenterVertical} 
                            active={verticalAlign === 'middle'} 
                            onClick={() => onUpdate({ verticalAlign: 'middle' })} 
                        />
                        <AlignButton 
                            icon={AlignEndVertical} 
                            active={verticalAlign === 'bottom'} 
                            onClick={() => onUpdate({ verticalAlign: 'bottom' })} 
                        />
                    </div>
                </div>

                {/* List Style */}
                <div className="flex items-center gap-3">
                    <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.textSettings.listStyle')}</span>
                    <div className="flex-1 flex bg-gray-100/50 p-0.5 rounded-lg">
                        <AlignButton 
                            icon={List} 
                            active={listStyle === 'bullet'} 
                            onClick={() => onUpdate({ listStyle: listStyle === 'bullet' ? 'none' : 'bullet' })} 
                        />
                        <AlignButton 
                            icon={ListOrdered} 
                            active={listStyle === 'ordered'} 
                            onClick={() => onUpdate({ listStyle: listStyle === 'ordered' ? 'none' : 'ordered' })} 
                        />
                        <AlignButton 
                            icon={Outdent} 
                            onClick={() => {}} 
                        />
                        <AlignButton 
                            icon={Indent} 
                            onClick={() => {}} 
                        />
                    </div>
                </div>

                {/* Decoration */}
                <div className="flex items-center gap-3">
                    <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.textSettings.decoration')}</span>
                    <div className="flex-1 flex bg-gray-100/50 p-0.5 rounded-lg">
                        <AlignButton 
                            label="B"
                            active={fontWeight === 'bold'} 
                            onClick={() => toggleDecoration('bold')} 
                        />
                        <AlignButton 
                            icon={Italic} 
                            active={fontStyle === 'italic'} 
                            onClick={() => toggleDecoration('italic')} 
                        />
                        <AlignButton 
                            icon={Underline} 
                            active={textDecoration === 'underline'} 
                            onClick={() => toggleDecoration('underline')} 
                        />
                    </div>
                </div>

                {/* Padding */}
                <div className="flex flex-col gap-3 mt-1 pt-3 border-t border-gray-100">
                    <span className="text-[12px] font-bold text-gray-800">{t('poster.textSettings.innerPadding')}</span>

                    <div className="flex items-center gap-3">
                        <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.textSettings.top')}</span>
                        <div className="flex-1 flex justify-end">
                            <NumericInput 
                                value={Number((paddingTop / DPI).toFixed(2))}
                                onChange={(v) => onUpdate({ paddingTop: v * DPI })}
                                min={0} max={10} step={0.1}
                            />
                        </div>
                    </div>
                    
                    <div className="flex items-center gap-3">
                        <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.textSettings.bottom')}</span>
                        <div className="flex-1 flex justify-end">
                            <NumericInput 
                                value={Number((paddingBottom / DPI).toFixed(2))}
                                onChange={(v) => onUpdate({ paddingBottom: v * DPI })}
                                min={0} max={10} step={0.1}
                            />
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.textSettings.left')}</span>
                        <div className="flex-1 flex justify-end">
                            <NumericInput 
                                value={Number((paddingLeft / DPI).toFixed(2))}
                                onChange={(v) => onUpdate({ paddingLeft: v * DPI })}
                                min={0} max={10} step={0.1}
                            />
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <span className="text-[11px] font-medium text-gray-600 w-[60px]">{t('poster.textSettings.right')}</span>
                        <div className="flex-1 flex justify-end">
                            <NumericInput 
                                value={Number((paddingRight / DPI).toFixed(2))}
                                onChange={(v) => onUpdate({ paddingRight: v * DPI })}
                                min={0} max={10} step={0.1}
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};



function PropertyColorPicker({ color, onChange }) {
    const [open, setOpen] = React.useState(false);
    const triggerRef = React.useRef(null);
    const bgStyle = { backgroundColor: color || '#000000' };

    return (
        <div className="relative">
            <button
                ref={triggerRef}
                onClick={() => setOpen(!open)}
                className="w-5 h-5 rounded hover:scale-110 transition-transform relative border border-gray-300 shadow-sm overflow-hidden"
                style={bgStyle}
            />
            {open && (
                <ColorPickerMenu 
                    color={color}
                    onChange={onChange}
                    onClose={() => setOpen(false)}
                    position="bottom"
                    align="end"
                    triggerRef={triggerRef}
                />
            )}
        </div>
    );
}

export default TextSettings;
