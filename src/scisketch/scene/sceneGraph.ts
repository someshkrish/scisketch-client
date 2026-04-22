export type NodeType = "group" | "rect" | "image" | "text";
export type NodeSubType = "section" | "header" | "imageContainer" | "caption" | "text";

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
};

export type SceneNode = {
  id: string;
  type: NodeType;
  subType?: NodeSubType;

  parent: string | null;
  children: string[];

  transform?: NodeTransform;
  properties?: NodeProperties;
};

export type SceneGraph = {
  root: string;
  nodes: Record<string, SceneNode>;
};
