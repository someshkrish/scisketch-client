import React from 'react';
import { shapes } from '../theme/colors';

export const SHAPES_DATA = [
    {
        id: 'shape-rect',
        name: 'Rectangle',
        type: 'rect',
        preview: (
            <svg width="40" height="40" viewBox="0 0 40 40">
                <rect x="5" y="10" width="30" height="20" fill={shapes.templateFill} stroke={shapes.templateStroke} strokeWidth="2"/>
            </svg>
        ),
        config: {
            type: 'rect',
            width: 100,
            height: 100,
            fill: shapes.templateFill,
            stroke: shapes.templateStroke,
            strokeWidth: 2
        }
    },
    {
        id: 'shape-circle',
        name: 'Circle',
        type: 'circle',
        preview: (
            <svg width="40" height="40" viewBox="0 0 40 40">
                <circle cx="20" cy="20" r="15" fill={shapes.templateFill} stroke={shapes.templateStroke} strokeWidth="2"/>
            </svg>
        ),
        config: {
            type: 'circle',
            radius: 50,
            width: 100, // For drag offset calculation
            height: 100, // For drag offset calculation
            fill: shapes.templateFill,
            stroke: shapes.templateStroke,
            strokeWidth: 2
        }
    },
    {
        id: 'shape-triangle',
        name: 'Triangle',
        type: 'regularPolygon',
        preview: (
            <svg width="40" height="40" viewBox="0 0 40 40">
                <polygon points="20,5 35,35 5,35" fill={shapes.templateFill} stroke={shapes.templateStroke} strokeWidth="2"/>
            </svg>
        ),
        config: {
            type: 'regularPolygon',
            sides: 3,
            radius: 50,
            width: 100,
            height: 87, // approx for centering
            fill: shapes.templateFill,
            stroke: shapes.templateStroke,
            strokeWidth: 2
        }
    },
    {
        id: 'shape-star',
        name: 'Star',
        type: 'star',
        preview: (
            <svg width="40" height="40" viewBox="0 0 40 40">
                <polygon points="20,5 24,15 35,15 26,22 29,32 20,26 11,32 14,22 5,15 16,15" fill={shapes.templateFill} stroke={shapes.templateStroke} strokeWidth="2"/>
            </svg>
        ),
        config: {
            type: 'star',
            numPoints: 5,
            innerRadius: 25,
            outerRadius: 50,
            width: 100,
            height: 100,
            fill: shapes.templateFill,
            stroke: shapes.templateStroke,
            strokeWidth: 2
        }
    },
    {
        id: 'shape-pentagon',
        name: 'Pentagon',
        type: 'regularPolygon',
        preview: (
            <svg width="40" height="40" viewBox="0 0 40 40">
                <polygon points="20,5 38,18 31,38 9,38 2,18" fill={shapes.templateFill} stroke={shapes.templateStroke} strokeWidth="2"/>
            </svg>
        ),
        config: {
            type: 'regularPolygon',
            sides: 5,
            radius: 50,
            width: 100,
            height: 100,
            fill: shapes.templateFill,
            stroke: shapes.templateStroke,
            strokeWidth: 2
        }
    },
     {
        id: 'shape-hexagon',
        name: 'Hexagon',
        type: 'regularPolygon',
        preview: (
            <svg width="40" height="40" viewBox="0 0 40 40">
                <polygon points="10,5 30,5 40,20 30,35 10,35 0,20" fill={shapes.templateFill} stroke={shapes.templateStroke} strokeWidth="2"/>
            </svg>
        ),
        config: {
            type: 'regularPolygon',
            sides: 6,
            radius: 50,
            width: 100,
            height: 100,
            fill: shapes.templateFill,
            stroke: shapes.templateStroke,
            strokeWidth: 2
        }
    }
];

export const LINES_DATA = [
    {
        id: 'line-simple',
        name: 'Line',
        type: 'line',
        preview: (
            <svg width="40" height="40" viewBox="0 0 40 40">
                <line x1="5" y1="35" x2="35" y2="5" stroke={shapes.templateStroke} strokeWidth="2"/>
            </svg>
        ),
        config: {
            type: 'line',
            points: [0, 100, 100, 0], // Diagonal line relative to start
            width: 100,
            height: 100,
            stroke: shapes.templateStroke,
            strokeWidth: 2
        }
    },
    {
        id: 'line-arrow',
        name: 'Arrow',
        type: 'arrow',
        preview: (
            <svg width="40" height="40" viewBox="0 0 40 40">
                <defs>
                    <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                        <polygon points="0 0, 10 3.5, 0 7" fill={shapes.templateStroke} />
                    </marker>
                </defs>
                <line x1="5" y1="20" x2="30" y2="20" stroke={shapes.templateStroke} strokeWidth="2" markerEnd="url(#arrowhead)"/>
                <polygon points="30,20 25,17 25,23" fill={shapes.templateStroke}/>
            </svg>
        ),
        config: {
            type: 'arrow',
            points: [0, 0, 100, 0],
            width: 100,
            height: 20,
            pointerLength: 10,
            pointerWidth: 10,
            stroke: shapes.templateStroke,
            strokeWidth: 2,
            fill: shapes.templateStroke
        }
    },
    {
         id: 'line-dashed',
         name: 'Dashed',
         type: 'line',
         preview: (
             <svg width="40" height="40" viewBox="0 0 40 40">
                 <line x1="5" y1="20" x2="35" y2="20" stroke={shapes.templateStroke} strokeWidth="2" strokeDasharray="4 2"/>
             </svg>
         ),
         config: {
             type: 'line',
             points: [0, 0, 100, 0],
             width: 100,
             height: 10,
             stroke: shapes.templateStroke,
             strokeWidth: 2,
             dash: [10, 5]
         }
     }
];
