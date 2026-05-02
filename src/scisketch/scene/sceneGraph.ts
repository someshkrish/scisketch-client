export type NodeType = "group" | "rect" | "image" | "text";
export type NodeSubType = "section" | "title" | "header" | "imageContainer" | "caption" | "text";

export type NodeTransform = {
  x: number;
  y: number;
};

export type NodeProperties = {
  width?: number;
  height?: number;
  text?: string;
  url?: string;
  locked?: boolean;
  fillColor?: string;
  borderColor?: string;
  borderWidth?: number;
  contentMargin?: number;
  headerColor?: string;
  headerTextColor?: string;
  textColor?: string;
  fill?: string;
  textAlign?: "left" | "center" | "right" | "justify";
  verticalAlign?: "top" | "middle" | "bottom";
  lineHeight?: number;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  contentLayoutState?: Record<string, any>;
  contentNumCols?: number;
  contentNumRows?: number;
  borderEdges?: string[];
  headerBorderColor?: string;
  headerBorderWidth?: number;
  headerBorderEdges?: string[];
  borderTopInsetStart?: number;
  borderTopInsetEnd?: number;
  borderBottomInsetStart?: number;
  borderBottomInsetEnd?: number;
  borderLeftInsetStart?: number;
  borderLeftInsetEnd?: number;
  borderRightInsetStart?: number;
  borderRightInsetEnd?: number;
  headerBorderTopInsetStart?: number;
  headerBorderTopInsetEnd?: number;
  headerBorderBottomInsetStart?: number;
  headerBorderBottomInsetEnd?: number;
  headerBorderLeftInsetStart?: number;
  headerBorderLeftInsetEnd?: number;
  headerBorderRightInsetStart?: number;
  headerBorderRightInsetEnd?: number;
};

export type SceneNode = {
  id: string;
  type: NodeType; // Konva type like group, rect, text, img etc
  subType?: NodeSubType; // poster component type like section, title, header, imageContainer, caption, text

  parent: string | null;
  children: string[];

  transform?: NodeTransform;
  properties?: NodeProperties;
};

export type SceneGraph = {
  root: string;
  nodes: Record<string, SceneNode>;
};
