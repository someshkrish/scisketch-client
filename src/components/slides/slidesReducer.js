import { recalculateShapePositions, getShapeBounds, findInFigure } from "../utils/ShapeUtils";

// Utility function to generate consistent IDs across all browsers
const generateId = () => {
  return `slide-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

const generateGroupId = () => {
  return `group-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

/** Get the array at "current level": root figure or a group's children. */
const getItemsAtLevel = (figure, parentGroupId) => {
  if (!parentGroupId) return figure;
  const group = findInFigure(figure, parentGroupId);
  return group?.type === "group" ? group.children || [] : figure;
};

/** Replace the array at current level with newItems (used for CREATE_GROUP and UPDATE_GROUP_CHILDREN). */
const replaceAtLevel = (figure, parentGroupId, newItems) => {
  if (!Array.isArray(figure)) return figure;
  if (!parentGroupId) return newItems;
  return figure.map((item) => {
    if (item.id === parentGroupId && item.type === "group") {
      return { ...item, children: newItems };
    }
    if (item.type === "group" && item.children) {
      return { ...item, children: replaceAtLevel(item.children, parentGroupId, newItems) };
    }
    return item;
  });
};

export const slidesReducer = (state, action) => {
  const normalizeOrder = (slides) => slides.map((slide, index) => ({
    ...slide,
    order: index
  }));

  switch (action.type) {
    case "CHANGE_SLIDE_COLOUR": {
      return {
        ...state,
        slides: state.slides.map(s =>
          s.id === action.id
            ? { ...s, colour: action.colour }
            : s
        ),
        colour: action.colour
      };
    }

    case "UPDATE_CANVA_SIZE": {
      return {
        ...state,
        slides: state.slides.map(s => {
          return {...s, width: action.width, height: action.height}
        }),
        width: action.width,
        height: action.height
      };
    }

    case "ADD_SLIDE": {
      const canvaId = generateId();
      const length = state.slides.length;
      const slides = normalizeOrder([...state.slides, {
        id: canvaId,
        order: length,
        title: `Slide ${length+1}`,
        figure: [],
        active: false,
        colour: state.colour,
        width: state.width,
        height: state.height
      }]);
      return {
        ...state,
        slides: slides.map(slide => ({
          ...slide,
          active: slide.id ===canvaId
        }))
      };
    }

    case "SELECT_SLIDE": {
      return { ...state, 
        slides: state.slides.map(slide => ({
          ...slide,
          active: slide.id === action.id
      }))};
    }

    case "REMOVE_SLIDE": {
      if (state.slides.length <= 1) return state;

      const removedIndex = state.slides.findIndex(
        s => s.id === action.id
      );

      if (removedIndex === -1) return state;

      const slides = normalizeOrder(
        state.slides.filter(s => s.id !== action.id)
      );

      const nextIndex =
        removedIndex >= slides.length
          ? slides.length - 1
          : removedIndex;
      
      return {
        ...state,
        slides : slides.map(slide => ({
          ...slide,
          active: slide.order === nextIndex
        }))
      };
    }

    case "UPDATE_FIGURE": {
      return {
        ...state,
        slides: state.slides.map(s =>
          s.active
            ? { ...s, figure: action.figure }
            : s
        )
      };
    }

    case "REORDER_SLIDES": {
      const slides = [...state.slides];
      const [moved] = slides.splice(action.from, 1);
      slides.splice(action.to, 0, moved);
      return { ...state, slides: normalizeOrder(slides) };
    }

    case "RENAME_SLIDE": {
      return {
        ...state,
        slides: state.slides.map(s =>
          s.id === action.id ? { ...s, title: action.title } : s
        )
      };
    }

    case "UPDATE_FIGURE_POS_ON_ALL_SLIDES": {
      const { width, height, activeAnchor } = action;
      return {
        ...state,
        width: width,
        height: height,
        slides: state.slides.map(slide => ({
          ...slide,
          width: width,
          height: height,
          figure: recalculateShapePositions(
            slide.figure,
            slide.width,
            slide.height,
            width,
            height,
            activeAnchor
          )
        }))
      };
    }

    case "CREATE_GROUP": {
      const activeSlide = state.slides.find((s) => s.active);
      if (!activeSlide) return state;
      const { itemIds, parentGroupId } = action;
      if (!itemIds || itemIds.length < 2) return state;

      const currentItems = getItemsAtLevel(activeSlide.figure, parentGroupId);
      const selected = currentItems.filter((s) => itemIds.includes(s.id));
      if (selected.length < 2) return state;

      const boundsList = selected.map((s) => getShapeBounds(s));
      const minX = Math.min(...boundsList.map((b) => b.minX));
      const minY = Math.min(...boundsList.map((b) => b.minY));

      const children = selected.map((s) => ({
        ...s,
        x: s.x - minX,
        y: s.y - minY,
      }));

      const groupId = generateGroupId();
      const newGroup = {
        id: groupId,
        type: "group",
        x: minX,
        y: minY,
        children,
      };

      const rest = currentItems.filter((s) => !itemIds.includes(s.id));
      const insertIndex = currentItems.findIndex((s) => s.id === itemIds[0]);
      const newItems = [...rest];
      newItems.splice(insertIndex >= 0 ? Math.min(insertIndex, rest.length) : rest.length, 0, newGroup);
      const newFigure = replaceAtLevel(activeSlide.figure, parentGroupId, newItems);

      return {
        ...state,
        slides: state.slides.map((s) =>
          s.active ? { ...s, figure: newFigure } : s
        ),
      };
    }

    case "UPDATE_GROUP_CHILDREN": {
      const activeSlide = state.slides.find((s) => s.active);
      if (!activeSlide) return state;
      const { groupId, children } = action;
      const group = findInFigure(activeSlide.figure, groupId);
      if (!group || group.type !== "group") return state;

      const updateGroupChildren = (figure, gid, newChildren) => {
        if (!Array.isArray(figure)) return figure;
        return figure.map((item) => {
          if (item.id === gid && item.type === "group") {
            return { ...item, children: newChildren };
          }
          if (item.type === "group" && item.children) {
            return { ...item, children: updateGroupChildren(item.children, gid, newChildren) };
          }
          return item;
        });
      };

      const newFigure = updateGroupChildren(activeSlide.figure, groupId, children);
      return {
        ...state,
        slides: state.slides.map((s) =>
          s.active ? { ...s, figure: newFigure } : s
        ),
      };
    }

    default:
      return state;
  }
};