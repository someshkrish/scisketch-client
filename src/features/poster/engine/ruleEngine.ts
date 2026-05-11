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
    // Sections allow text, images, and captions as direct layout items.
    // Captions are still constrained by attachment rules elsewhere.
    return ["text", "imageContainer", "caption"].includes(subType);
  }

  // 3. Title-specific rules
  if (parent.subType === "title") {
    // Title doesn't allow headers
    if (subType === "header") return false;
    // Titles allow text, images, and captions as direct layout items.
    return ["text", "imageContainer", "caption"].includes(subType);
  }

  return true;
}

/**
 * Validates the entire structure of a section/title.
 * Used for consistency checks after batch updates.
 */
export function validateSection(children: SceneNode[], subType?: string): { valid: boolean; error?: string } {
  const hasHeader = children.some(c => c.subType === "header");

  if (subType === "title" && hasHeader) {
    return { valid: false, error: "Titles cannot contain headers." };
  }

  if (subType === "section") {
    const headerCount = children.filter(c => c.subType === "header").length;
    if (headerCount > 1) return { valid: false, error: "Sections can only have one header." };
  }

  return { valid: true };
}
