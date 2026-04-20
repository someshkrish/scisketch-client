import { SceneNode } from "../scene/sceneGraph";

export type AllowedNodeTypes = "header" | "imageContainer" | "text" | "caption";

export const rules = {
  section: {
    allow: ["header", "imageContainer", "text", "caption"] as AllowedNodeTypes[]
  }
};

export function canDrop(parent: SceneNode, type: string, children: SceneNode[]): boolean {
  if (parent.subType !== "section" && parent.subType !== "title") return true;

  if (type === "imageContainer") {
    // Only one image allowed
    return !children.some(c => c.subType === "imageContainer");
  }

  if (type === "text") {
    // No text if image exists (per spec)
    return !children.some(c => c.subType === "imageContainer");
  }

  if (parent.subType === "title") {
    // Title doesn't allow headers
    if (type === "header") return false;
  }

  if (type === "caption") {
    // Caption only if image exists
    return children.some(c => c.subType === "imageContainer");
  }

  if (type === "header") {
    // Usually section starts with a header, only one allowed
    return !children.some(c => c.subType === "header");
  }

  return true;
}

/**
 * Ensures structural rules during creation or update.
 * Example: No text if image exists.
 */
export function validateSection(children: SceneNode[], subType?: string): { valid: boolean; error?: string } {
  const hasImage = children.some(c => c.subType === "imageContainer");
  const hasText = children.some(c => c.subType === "text");
  const hasCaption = children.some(c => c.subType === "caption");
  const hasHeader = children.some(c => c.subType === "header");

  if (subType === "title") {
    if (hasHeader) return { valid: false, error: "Titles cannot contain headers." };
  }

  if (hasImage && hasText) {
    return { valid: false, error: "Layout blocks cannot contain both text and images." };
  }

  if (hasCaption && !hasImage) {
    return { valid: false, error: "Captions require an image container." };
  }

  return { valid: true };
}
