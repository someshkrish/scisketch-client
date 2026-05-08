import { SceneNode } from "@/poster/scene/sceneGraph";

export type AllowedNodeTypes = "header" | "imageContainer" | "text" | "caption";

/**
 * Validates if a specific subType can be dropped into a parent node.
 */
export function canDrop(parent: SceneNode, subType: string, children: SceneNode[]): boolean {
  // Only apply strict rules to poster layout blocks (section/title)
  if (parent.subType !== "section" && parent.subType !== "title") return true;

  // 1. Prohibit nested layout blocks
  if (subType === "section" || subType === "title") return false;

  // 2. Section-specific rules
  if (parent.subType === "section") {
    if (subType === "header") {
      // Only one header allowed per section
      return !children.some(c => c.subType === "header");
    }
    // Sections allow text and imageContainer as direct layout items
    // Captions are attached to images, not direct children of the section
    if (subType === "caption") return false;
    return ["text", "imageContainer"].includes(subType);
  }

  // 3. Title-specific rules
  if (parent.subType === "title") {
    // Title doesn't allow headers or captions
    if (subType === "header" || subType === "caption") return false;
    // Titles allow text and imageContainer as direct layout items
    return ["text", "imageContainer"].includes(subType);
  }

  return true;
}

/**
 * Validates the entire structure of a section/title.
 * Used for consistency checks after batch updates.
 */
export function validateSection(children: SceneNode[], subType?: string): { valid: boolean; error?: string } {
  const hasHeader = children.some(c => c.subType === "header");
  const directCaptions = children.some(c => c.subType === "caption");

  if (subType === "title" && hasHeader) {
    return { valid: false, error: "Titles cannot contain headers." };
  }

  if (subType === "section") {
    const headerCount = children.filter(c => c.subType === "header").length;
    if (headerCount > 1) return { valid: false, error: "Sections can only have one header." };
  }

  if (directCaptions) {
    return { valid: false, error: "Captions must be attached to images, not placed directly in the layout." };
  }

  return { valid: true };
}
