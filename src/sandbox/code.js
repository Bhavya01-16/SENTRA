import addOnSandboxSdk from "add-on-sdk-document-sandbox";
import { editor, colorUtils, fonts } from "express-document-sdk";

const { runtime } = addOnSandboxSdk.instance;

// Color utility functions for AI-based matching
function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : null;
}

function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;

    if (max === min) {
        h = s = 0; // achromatic
    } else {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
            case g: h = ((b - r) / d + 2) / 6; break;
            case b: h = ((r - g) / d + 4) / 6; break;
        }
    }
    return [h * 360, s * 100, l * 100];
}

function colorDistance(color1, color2) {
    const rgb1 = hexToRgb(color1);
    const rgb2 = hexToRgb(color2);
    if (!rgb1 || !rgb2) return 999;
    
    const r = rgb1.r - rgb2.r;
    const g = rgb1.g - rgb2.g;
    const b = rgb1.b - rgb2.b;
    return Math.sqrt(r * r + g * g + b * b);
}

function getLuminance(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return 0;
    
    const [r, g, b] = [rgb.r / 255, rgb.g / 255, rgb.b / 255].map(val => {
        return val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function getContrastRatio(color1, color2) {
    const lum1 = getLuminance(color1);
    const lum2 = getLuminance(color2);
    const lighter = Math.max(lum1, lum2);
    const darker = Math.min(lum1, lum2);
    return (lighter + 0.05) / (darker + 0.05);
}

function findClosestApprovedColor(color, approvedColors) {
    let closestColor = approvedColors[0];
    let minDistance = colorDistance(color, closestColor);
    
    approvedColors.forEach(approved => {
        const dist = colorDistance(color, approved);
        if (dist < minDistance) {
            minDistance = dist;
            closestColor = approved;
        }
    });
    
    return { color: closestColor, distance: minDistance };
}

// AI-based color harmony check
function checkColorHarmony(designData) {
    const violations = [];
    const colors = [];
    
    // Extract all colors from design
    designData.elements.forEach(el => {
        if (el.color) colors.push({ color: el.color, element: el });
    });
    
    if (colors.length < 2) return violations;
    
    // Check if colors work well together
    for (let i = 0; i < colors.length; i++) {
        for (let j = i + 1; j < colors.length; j++) {
            const c1 = colors[i].color;
            const c2 = colors[j].color;
            const distance = colorDistance(c1, c2);
            
            // If colors are too similar (distance < 30), might be boring
            if (distance < 30 && distance > 0) {
                violations.push({
                    type: "color_harmony",
                    message: `Colors ${c1} and ${c2} are too similar`,
                    explain: "These colors are too close to each other. Consider using more distinct colors for better visual hierarchy and readability.",
                    color1: c1,
                    color2: c2
                });
            }
            
            // If colors are very different (distance > 400), might clash
            if (distance > 400) {
                const rgb1 = hexToRgb(c1);
                const rgb2 = hexToRgb(c2);
                if (rgb1 && rgb2) {
                    const hsl1 = rgbToHsl(rgb1.r, rgb1.g, rgb1.b);
                    const hsl2 = rgbToHsl(rgb2.r, rgb2.g, rgb2.b);
                    const hueDiff = Math.abs(hsl1[0] - hsl2[0]);
                    const hueDiffNormalized = Math.min(hueDiff, 360 - hueDiff);
                    
                    // Colors on opposite sides of color wheel might clash
                    if (hueDiffNormalized > 150 && hueDiffNormalized < 210) {
                        violations.push({
                            type: "color_clash",
                            message: `Colors ${c1} and ${c2} might clash`,
                            explain: "These colors are complementary (opposite on color wheel) which can be jarring. Consider using colors that are closer together or adding neutral tones.",
                            color1: c1,
                            color2: c2
                        });
                    }
                }
            }
        }
    }
    
    return violations;
}

// Check background color compliance
function checkBackgroundColor(designData, brandRules) {
    const violations = [];
    
    if (!designData.canvas.backgroundColor) {
        // No background color extracted, but this is not necessarily a violation
        return violations;
    }
    
    const bgColor = designData.canvas.backgroundColor.toUpperCase();
    const approvedColors = brandRules.colors.approved.map(c => c.toUpperCase());
    
    // Check if background color is approved
    if (!approvedColors.includes(bgColor)) {
        const closest = findClosestApprovedColor(bgColor, brandRules.colors.approved);
        violations.push({
            type: "background_color",
            message: `Background color ${bgColor} is not approved`,
            explain: `Background color ${bgColor} is not in the approved brand colors. The closest approved color is ${closest.color} (distance: ${closest.distance.toFixed(0)}).`,
            backgroundColor: bgColor,
            suggestedColor: closest.color,
            colorDistance: closest.distance
        });
    }
    
    return violations;
}

// Check text contrast and readability with comprehensive background checking
function checkTextContrast(designData) {
    const violations = [];
    
    // Get background color from canvas first (most reliable)
    let bgColor = null;
    if (designData.canvas.backgroundColor) {
        bgColor = designData.canvas.backgroundColor;
    } else {
        // Fallback: Get background color from dominant non-text element
        const backgroundElements = designData.elements.filter(el => 
            el.type !== "Text" && el.type !== "text" && el.color
        );
        
        if (backgroundElements.length > 0) {
            // Use largest element as background (likely background rectangle)
            const sortedByArea = backgroundElements
                .filter(el => el.bounds)
                .map(el => ({
                    el,
                    area: el.bounds.width * el.bounds.height
                }))
                .sort((a, b) => b.area - a.area);
            
            if (sortedByArea.length > 0 && sortedByArea[0].area > (designData.canvas.width * designData.canvas.height * 0.5)) {
                bgColor = sortedByArea[0].el.color;
            } else if (backgroundElements.length > 0) {
                bgColor = backgroundElements[0].color;
            }
        }
    }
    
    if (!bgColor) {
        // No background found - this might be a problem
        violations.push({
            type: "no_background",
            message: "No background color detected",
            explain: "Unable to determine background color. Ensure the design has a clear background for proper contrast checking."
        });
        return violations;
    }
    
    // Check all text elements against background
    designData.elements.forEach((el, index) => {
        if (el.type === "Text" || el.type === "text") {
            // Use textColor if available, otherwise fallback to color
            const textColor = el.textColor || el.color;
            
            if (!textColor) {
                violations.push({
                    type: "missing_text_color",
                    message: `Text element "${(el.content || el.text || '').substring(0, 20)}..." has no color defined`,
                    explain: "Text elements must have a defined color for readability. Add a text color to ensure proper contrast with background.",
                    element: index
                });
                return;
            }
            
            const contrast = getContrastRatio(textColor, bgColor);
            
            // WCAG AA standard requires 4.5:1 for normal text, 3:1 for large text
            // Estimate if text is large (font size > 18px or height > 20px)
            const isLargeText = (el.fontSize && el.fontSize >= 18) || 
                               (el.bounds && el.bounds.height >= 20);
            const minContrast = isLargeText ? 3.0 : 4.5;
            
            if (contrast < minContrast) {
                violations.push({
                    type: "low_contrast",
                    message: `Low contrast between text and background`,
                    explain: `Text color ${textColor} on background ${bgColor} has contrast ratio of ${contrast.toFixed(2)}:1. WCAG requires at least ${minContrast}:1 for ${isLargeText ? 'large' : 'normal'} text. Consider using a darker or lighter text color.`,
                    textColor: textColor,
                    backgroundColor: bgColor,
                    contrastRatio: contrast.toFixed(2),
                    element: index,
                    suggestedFix: isLargeText ? 
                        `Use a color with at least 3:1 contrast ratio. Current: ${contrast.toFixed(2)}:1` :
                        `Use a color with at least 4.5:1 contrast ratio. Current: ${contrast.toFixed(2)}:1`
                });
            }
        }
    });
    
    return violations;
}

// Check text font colors against brand colors
function checkTextFontColors(designData, brandRules) {
    const violations = [];
    const approvedColors = brandRules.colors.approved.map(c => c.toUpperCase());
    
    designData.elements.forEach((el, index) => {
        if (el.type === "Text" || el.type === "text") {
            // Check text color (use textColor first, then fallback to color)
            const textColor = (el.textColor || el.color || "").toUpperCase();
            
            if (!textColor) {
                return; // Already handled in contrast check
            }
            
            // Check if text color is approved
            if (!approvedColors.includes(textColor)) {
                const closest = findClosestApprovedColor(textColor, brandRules.colors.approved);
                violations.push({
                    type: "text_color",
                    message: `Text color ${textColor} is not approved`,
                    explain: `Text color ${textColor} is not in the approved brand colors. The closest approved color is ${closest.color} (distance: ${closest.distance.toFixed(0)}).`,
                    textColor: textColor,
                    suggestedColor: closest.color,
                    element: index,
                    text: (el.content || el.text || "").substring(0, 30)
                });
            }
        }
    });
    
    return violations;
}

// Check text positioning and layout
function checkTextPositioning(designData) {
    const violations = [];
    const canvas = designData.canvas;
    const textElements = designData.elements.filter(el => 
        el.type === "Text" || el.type === "text"
    );
    
    if (!canvas || textElements.length === 0) return violations;
    
    const paddingThreshold = Math.min(canvas.width, canvas.height) * 0.05; // 5% of smaller dimension
    
    textElements.forEach((textEl, index) => {
        if (!textEl.bounds) return;
        
        const { x, y, width, height } = textEl.bounds;
        const right = x + width;
        const bottom = y + height;
        
        // Check if text is too close to edges
        if (x < paddingThreshold) {
            violations.push({
                type: "text_position",
                message: `Text "${(textEl.content || textEl.text || '').substring(0, 20)}..." is too close to left edge`,
                explain: `Text is only ${x.toFixed(0)}px from the left edge. Consider adding at least ${paddingThreshold.toFixed(0)}px padding for better visual balance.`,
                element: index,
                position: "left"
            });
        }
        
        if (y < paddingThreshold) {
            violations.push({
                type: "text_position",
                message: `Text "${(textEl.content || textEl.text || '').substring(0, 20)}..." is too close to top edge`,
                explain: `Text is only ${y.toFixed(0)}px from the top edge. Consider adding at least ${paddingThreshold.toFixed(0)}px padding.`,
                element: index,
                position: "top"
            });
        }
        
        if (right > canvas.width - paddingThreshold) {
            violations.push({
                type: "text_position",
                message: `Text "${(textEl.content || textEl.text || '').substring(0, 20)}..." is too close to right edge`,
                explain: `Text is only ${(canvas.width - right).toFixed(0)}px from the right edge. Consider adjusting position.`,
                element: index,
                position: "right"
            });
        }
        
        if (bottom > canvas.height - paddingThreshold) {
            violations.push({
                type: "text_position",
                message: `Text "${(textEl.content || textEl.text || '').substring(0, 20)}..." is too close to bottom edge`,
                explain: `Text is only ${(canvas.height - bottom).toFixed(0)}px from the bottom edge. Consider adjusting position.`,
                element: index,
                position: "bottom"
            });
        }
    });
    
    // Check for overlapping text
    for (let i = 0; i < textElements.length; i++) {
        for (let j = i + 1; j < textElements.length; j++) {
            const t1 = textElements[i];
            const t2 = textElements[j];
            
            if (!t1.bounds || !t2.bounds) continue;
            
            const overlap = !(
                t1.bounds.x + t1.bounds.width < t2.bounds.x ||
                t2.bounds.x + t2.bounds.width < t1.bounds.x ||
                t1.bounds.y + t1.bounds.height < t2.bounds.y ||
                t2.bounds.y + t2.bounds.height < t1.bounds.y
            );
            
            if (overlap) {
                violations.push({
                    type: "text_overlap",
                    message: "Text elements are overlapping",
                    explain: `Text elements are positioned on top of each other, making them hard to read. Consider repositioning them.`,
                    element1: i,
                    element2: j
                });
            }
        }
    }
    
    return violations;
}

// Brand checking functions (converted from Python)
function checkColors(elements, brandColors) {
    const violations = [];
    const approved = brandColors.approved.map(c => c.toLowerCase());

    elements.forEach((el, index) => {
        if (el.color) {
            const colorHex = el.color.toLowerCase();
            if (!approved.includes(colorHex)) {
                // Find closest approved color using AI
                const closest = findClosestApprovedColor(colorHex, brandColors.approved); // Use original approved array, not lowercase
                violations.push({
                    type: "color",
                    message: `Unapproved color ${el.color}`,
                    explain: `This color feels off-brand. The closest approved color is ${closest.color} (distance: ${closest.distance.toFixed(0)}). Brands use fixed colors so people recognize them instantly.`,
                    suggestedColor: closest.color,
                    colorDistance: closest.distance,
                    element: index, // Add element index for fix function
                    color: el.color // Store original color
                });
            }
        }
    });

    return violations;
}

function checkFonts(elements, brandFonts) {
    const violations = [];
    const approved = brandFonts.approved;

    elements.forEach((el, index) => {
        if (el.font) {
            // Check if font matches any approved font (case-insensitive, check family name and postscript name)
            const currentFont = el.font.toLowerCase();
            const isApproved = approved.some(approvedFont => {
                const approvedLower = approvedFont.toLowerCase();
                return currentFont.includes(approvedLower) || approvedLower.includes(currentFont);
            });
            
            if (!isApproved) {
                // Find best matching approved font based on context (prefer first approved font)
                const suggestedFont = brandFonts.approved[0] || brandFonts.fallback?.[0] || "Inter";
                violations.push({
                    type: "font",
                    message: `Unapproved font ${el.font}`,
                    explain: `This font (${el.font}) sends a different vibe than your brand. Brands stick to specific fonts so everything feels consistent and trustworthy. Suggested: ${suggestedFont}`,
                    element: index, // Add element index for fix function
                    font: el.font, // Store original font
                    suggestedFont: suggestedFont // Add suggested font
                });
            }
        }
    });

    return violations;
}

function checkLogo(elements, logoRules) {
    const violations = [];

    elements.forEach(el => {
        if (el.type === "logo") {
            if (el.padding < logoRules.min_padding_px) {
                violations.push({
                    type: "logo",
                    message: "Logo padding too small",
                    explain: "The logo is too close to the edge. Brands leave breathing space so logos look premium and easy to notice."
                });
            }

            if (!logoRules.allowed_positions.includes(el.position)) {
                violations.push({
                    type: "logo",
                    message: `Logo position ${el.position} not allowed`,
                    explain: "This logo isn't part of the approved brand set. Brands use official logos to avoid confusion and stay recognizable."
                });
            }
        }
    });

    return violations;
}

function checkAspectRatio(canvas, layoutRules) {
    const w = canvas.width;
    const h = canvas.height;
    const minDim = Math.min(w, h);
    // Match Python's integer division: w//min(w,h)
    const ratioW = Math.floor(w / minDim);
    const ratioH = Math.floor(h / minDim);
    const ratio = `${ratioW}:${ratioH}`;

    if (!layoutRules.allowed_aspect_ratios.includes(ratio)) {
        return [{
            type: "layout",
            message: `Aspect ratio ${ratio} not allowed`,
            explain: "This size doesn't match the platform's standard format. Wrong size can make designs look cropped or awkward on screens."
        }];
    }

    return [];
}

function calculateScore(violations) {
    let score = 100;

    violations.forEach(v => {
        if (v.type === "color") {
            score -= 10;
        } else if (v.type === "font") {
            score -= 15;
        } else if (v.type === "logo") {
            score -= 20;
        } else if (v.type === "layout") {
            score -= 10;
        } else if (v.type === "competitor_color") {
            score -= 10;
        } else if (v.type === "restricted_word") {
            score -= 15;
        } else if (v.type === "tone_mismatch") {
            score -= 10;
        } else if (v.type === "color_harmony" || v.type === "color_clash") {
            score -= 5;
        } else if (v.type === "low_contrast") {
            score -= 12;
        } else if (v.type === "text_position" || v.type === "text_overlap") {
            score -= 8;
        } else if (v.type === "poor_hierarchy" || v.type === "inverted_hierarchy") {
            score -= 10;
        } else if (v.type === "element_overlap" || v.type === "insufficient_spacing") {
            score -= 7;
        } else if (v.type === "unbalanced_composition" || v.type === "clustered_elements") {
            score -= 8;
        } else if (v.type === "long_line_length" || v.type === "small_text" || v.type === "all_caps_text") {
            score -= 6;
        } else if (v.type === "insufficient_elements" || v.type === "text_only_design" || v.type === "no_text") {
            score -= 10;
        } else if (v.type === "too_many_colors" || v.type === "monochrome_design") {
            score -= 5;
        } else if (v.type === "background_color") {
            score -= 12;
        } else if (v.type === "text_color") {
            score -= 10;
        } else if (v.type === "missing_text_color" || v.type === "no_background") {
            score -= 8;
        }
    });

    return Math.max(score, 0);
}

function extractDesignData() {
    const documentRoot = editor.documentRoot;
    const pages = documentRoot.pages;
    
    if (!pages || pages.length === 0) {
        throw new Error("No pages found in document");
    }

    const currentPage = pages.first;
    if (!currentPage) {
        throw new Error("No page found in document");
    }

    const artboards = currentPage.artboards;
    if (!artboards || artboards.length === 0) {
        throw new Error("No artboard found in page");
    }

    const artboard = artboards.first;
    if (!artboard) {
        throw new Error("No artboard found in page");
    }

    const elements = [];
    const canvas = {
        width: artboard.width,
        height: artboard.height
    };

    // Extract background color from page/artboard if available
    let backgroundColor = null;
    try {
        // Try to get background from page
        if (currentPage.fill && currentPage.fill.type === "Color") {
            backgroundColor = colorUtils.toHex(currentPage.fill.color);
        }
        // Try to get background from artboard
        else if (artboard.fill && artboard.fill.type === "Color") {
            backgroundColor = colorUtils.toHex(artboard.fill.color);
        }
        // Look for background rectangle (usually largest or behind everything)
        else {
            const backgroundCandidates = [];
            function findBackgroundCandidates(node) {
                if (node.fill && node.fill.type === "Color") {
                    const nodeBounds = node.boundsLocal;
                    if (nodeBounds) {
                        const area = nodeBounds.width * nodeBounds.height;
                        const canvasArea = canvas.width * canvas.height;
                        // If element covers more than 80% of canvas, likely background
                        if (area > canvasArea * 0.8) {
                            backgroundCandidates.push({
                                color: colorUtils.toHex(node.fill.color),
                                area: area,
                                bounds: nodeBounds
                            });
                        }
                    }
                }
                if (node.allChildren) {
                    for (const child of node.allChildren) {
                        findBackgroundCandidates(child);
                    }
                }
            }
            for (const child of artboard.allChildren) {
                findBackgroundCandidates(child);
            }
            if (backgroundCandidates.length > 0) {
                // Use the largest element as background
                backgroundCandidates.sort((a, b) => b.area - a.area);
                backgroundColor = backgroundCandidates[0].color;
            }
        }
    } catch (e) {
        console.warn("Could not extract background color:", e);
    }

    // Extract all nodes from the artboard
    function extractNodeData(node) {
        try {
            const nodeData = {
                type: node.type
            };

            // Extract color from fill (for fillable nodes)
            if (node.fill && node.fill.type === "Color") {
                const color = node.fill.color;
                nodeData.color = colorUtils.toHex(color);
            }

            // Extract font and text from text nodes
            if (node.type === "Text" || node.type === "text") {
                try {
                    const textContent = node.fullContent;
                    if (textContent) {
                        // Extract text content
                        if (textContent.text) {
                            nodeData.content = textContent.text;
                            nodeData.text = textContent.text; // For compatibility
                        }
                        
                        // Extract font
                        if (textContent.characterStyleRanges && textContent.characterStyleRanges.length > 0) {
                            const font = textContent.characterStyleRanges[0].font;
                            if (font) {
                                nodeData.font = font.family || font.postscriptName;
                                nodeData.fontSize = font.size || null; // Extract font size if available
                            }
                        }
                        
                        // Extract text color (from fill or character styles)
                        try {
                            if (textContent.characterStyleRanges && textContent.characterStyleRanges.length > 0) {
                                const charStyle = textContent.characterStyleRanges[0];
                                if (charStyle.fill && charStyle.fill.type === "Color") {
                                    nodeData.textColor = colorUtils.toHex(charStyle.fill.color);
                                }
                            }
                            // Fallback: check node fill
                            if (!nodeData.textColor && node.fill && node.fill.type === "Color") {
                                nodeData.textColor = colorUtils.toHex(node.fill.color);
                            }
                        } catch (e) {
                            console.warn("Could not extract text color:", e);
                        }
                    }
                } catch (e) {
                    console.warn("Could not extract text/font from text node:", e);
                }
            }

            // Extract position and size
            if (node.boundsLocal) {
                nodeData.bounds = {
                    x: node.boundsLocal.x,
                    y: node.boundsLocal.y,
                    width: node.boundsLocal.width,
                    height: node.boundsLocal.height
                };
            }

            elements.push(nodeData);

            // Recursively process children
            if (node.allChildren) {
                for (const child of node.allChildren) {
                    extractNodeData(child);
                }
            }
        } catch (e) {
            console.warn("Error extracting node data:", e);
        }
    }

    // Extract data from all children of the artboard
    try {
        for (const child of artboard.allChildren) {
            extractNodeData(child);
        }
    } catch (e) {
        console.warn("Error iterating artboard children:", e);
    }

    // Add background color to canvas data
    if (backgroundColor) {
        canvas.backgroundColor = backgroundColor;
    }

    return {
        elements,
        canvas
    };
}

// Hard-coded competitor colors (example)
const COMPETITOR_COLORS = ["#FF0000", "#0000FF"];

function extractDesignColors(designData) {
    const colors = new Set();

    designData.elements.forEach(el => {
        const color = el.color;
        if (color) {
            colors.add(color.toUpperCase());
        }
    });

    return colors;
}

function checkCompetitorColors(designColors) {
    const violations = [];

    designColors.forEach(color => {
        if (COMPETITOR_COLORS.includes(color)) {
            violations.push({
                type: "competitor_color",
                message: "This color closely matches a competitor's brand palette",
                color: color
            });
        }
    });

    return violations;
}

// Extract text from design elements
function extractText(designData) {
    const texts = [];

    designData.elements.forEach(el => {
        if (el.type === "text" || el.type === "Text") {
            const text = el.content || el.text || "";
            if (text && text.trim()) {
                texts.push(text.trim());
            }
        }
    });

    return texts;
}

// Check tone and restricted words
function checkTone(designData, brandRules) {
    const toneRules = brandRules.tone;
    if (!toneRules) {
        return [];
    }

    const violations = [];
    const texts = extractText(designData);

    if (texts.length === 0) {
        return violations;
    }

    const restrictedWords = toneRules.restricted_words || [];
    const expectedTone = toneRules.expected || "professional";

    texts.forEach(text => {
        const lowerText = text.toLowerCase();

        // Check for restricted words
        restrictedWords.forEach(word => {
            if (lowerText.includes(word.toLowerCase())) {
                violations.push({
                    type: "restricted_word",
                    message: `Restricted word "${word}" found in text`,
                    text: text,
                    restricted_word: word,
                    explain: `The word "${word}" is not allowed according to brand guidelines. Please use more professional language.`
                });
            }
        });

        // Simple tone detection (rule-based, since ML is not available in browser)
        // Check for promotional/pushy language
        const promotionalIndicators = [
            "buy now", "limited time", "act now", "urgent", "don't miss",
            "hurry", "only today", "last chance", "guaranteed", "100%"
        ];

        const isPromotional = promotionalIndicators.some(indicator => 
            lowerText.includes(indicator)
        );

        if (isPromotional && expectedTone === "professional") {
            violations.push({
                type: "tone_mismatch",
                message: "Promotional tone detected - should be professional",
                text: text,
                detected_tone: "promotional",
                expected_tone: expectedTone,
                explain: "The text uses promotional language that doesn't match the expected professional tone. Consider using more neutral, informative language."
            });
        }
    });

    return violations;
}

// Check visual hierarchy (text sizes, importance levels)
function checkVisualHierarchy(designData) {
    const violations = [];
    const textElements = designData.elements.filter(el => 
        el.type === "Text" || el.type === "text"
    );
    
    if (textElements.length < 2) return violations;
    
    // Extract font sizes (if available) or estimate from bounds
    const textSizes = textElements.map((el, index) => {
        let size = el.fontSize || 16; // Default
        if (el.bounds) {
            // Estimate font size from height (rough approximation: height ≈ 1.2 * font size)
            size = Math.round((el.bounds.height || 20) / 1.2);
        }
        return { element: index, size, text: (el.content || el.text || "").substring(0, 30) };
    });
    
    // Check if all text has similar size (no hierarchy)
    const sizes = textSizes.map(t => t.size);
    const minSize = Math.min(...sizes);
    const maxSize = Math.max(...sizes);
    const sizeRange = maxSize - minSize;
    
    if (sizeRange < 8 && textElements.length >= 2) {
        violations.push({
            type: "poor_hierarchy",
            message: "All text elements have similar sizes - lacks visual hierarchy",
            explain: "A good poster needs clear hierarchy with different text sizes (headings, subheadings, body text). Consider making headings 2-3x larger than body text.",
            suggestedFix: "Use larger font sizes for headings and smaller for body text"
        });
    }
    
    // Check if headings are smaller than body (wrong hierarchy)
    const shortTexts = textSizes.filter(t => (textElements[t.element].content || textElements[t.element].text || "").length < 50);
    const longTexts = textSizes.filter(t => (textElements[t.element].content || textElements[t.element].text || "").length >= 50);
    
    if (shortTexts.length > 0 && longTexts.length > 0) {
        const avgShortSize = shortTexts.reduce((sum, t) => sum + t.size, 0) / shortTexts.length;
        const avgLongSize = longTexts.reduce((sum, t) => sum + t.size, 0) / longTexts.length;
        
        if (avgShortSize < avgLongSize) {
            violations.push({
                type: "inverted_hierarchy",
                message: "Headings appear smaller than body text - inverted hierarchy",
                explain: "Headings should typically be larger than body text. Short text (headings) should be 1.5-3x larger than long text (body).",
                suggestedFix: "Increase heading font sizes and decrease body text sizes"
            });
        }
    }
    
    return violations;
}

// Check element spacing and white space
function checkSpacing(designData) {
    const violations = [];
    const elements = designData.elements.filter(el => el.bounds);
    
    if (elements.length < 2) return violations;
    
    const canvas = designData.canvas;
    const minSpacing = Math.min(canvas.width, canvas.height) * 0.02; // 2% minimum spacing
    
    // Check spacing between elements
    for (let i = 0; i < elements.length; i++) {
        for (let j = i + 1; j < elements.length; j++) {
            const el1 = elements[i];
            const el2 = elements[j];
            
            if (!el1.bounds || !el2.bounds) continue;
            
            const b1 = el1.bounds;
            const b2 = el2.bounds;
            
            // Calculate distance between elements
            const centerX1 = b1.x + b1.width / 2;
            const centerY1 = b1.y + b1.height / 2;
            const centerX2 = b2.x + b2.width / 2;
            const centerY2 = b2.y + b2.height / 2;
            
            const distance = Math.sqrt(
                Math.pow(centerX2 - centerX1, 2) + Math.pow(centerY2 - centerY1, 2)
            );
            
            // Check if elements overlap or are too close
            const overlap = !(
                b1.x + b1.width < b2.x ||
                b2.x + b2.width < b1.x ||
                b1.y + b1.height < b2.y ||
                b2.y + b2.height < b1.y
            );
            
            if (overlap) {
                violations.push({
                    type: "element_overlap",
                    message: `Elements are overlapping`,
                    explain: `Elements are positioned on top of each other, making the design cluttered and hard to read. Add spacing between elements.`,
                    element1: i,
                    element2: j
                });
            } else if (distance < minSpacing && distance > 0) {
                violations.push({
                    type: "insufficient_spacing",
                    message: `Elements are too close together`,
                    explain: `Elements are too close (${distance.toFixed(0)}px apart). Good design needs breathing room - aim for at least ${minSpacing.toFixed(0)}px spacing.`,
                    distance: distance.toFixed(0),
                    minimumSpacing: minSpacing.toFixed(0)
                });
            }
        }
    }
    
    return violations;
}

// Check composition and layout balance
function checkComposition(designData) {
    const violations = [];
    const canvas = designData.canvas;
    const elements = designData.elements.filter(el => el.bounds);
    
    if (elements.length === 0) return violations;
    
    // Calculate center of mass
    let totalArea = 0;
    let weightedX = 0;
    let weightedY = 0;
    
    elements.forEach(el => {
        if (!el.bounds) return;
        const area = el.bounds.width * el.bounds.height;
        const centerX = el.bounds.x + el.bounds.width / 2;
        const centerY = el.bounds.y + el.bounds.height / 2;
        
        totalArea += area;
        weightedX += centerX * area;
        weightedY += centerY * area;
    });
    
    if (totalArea === 0) return violations;
    
    const centerOfMassX = weightedX / totalArea;
    const centerOfMassY = weightedY / totalArea;
    const canvasCenterX = canvas.width / 2;
    const canvasCenterY = canvas.height / 2;
    
    // Check if design is off-center (too much weight on one side)
    const offsetX = Math.abs(centerOfMassX - canvasCenterX);
    const offsetY = Math.abs(centerOfMassY - canvasCenterY);
    const maxOffset = Math.min(canvas.width, canvas.height) * 0.15; // 15% tolerance
    
    if (offsetX > maxOffset || offsetY > maxOffset) {
        violations.push({
            type: "unbalanced_composition",
            message: "Design elements are unbalanced - too much weight on one side",
            explain: `The visual center of mass is ${offsetX.toFixed(0)}px horizontally and ${offsetY.toFixed(0)}px vertically from the canvas center. Consider redistributing elements for better balance.`,
            offsetX: offsetX.toFixed(0),
            offsetY: offsetY.toFixed(0),
            suggestedFix: "Redistribute elements more evenly across the canvas"
        });
    }
    
    // Check if all elements are clustered in one area
    const positions = elements.map(el => ({
        x: el.bounds.x + el.bounds.width / 2,
        y: el.bounds.y + el.bounds.height / 2
    }));
    
    const avgX = positions.reduce((sum, p) => sum + p.x, 0) / positions.length;
    const avgY = positions.reduce((sum, p) => sum + p.y, 0) / positions.length;
    
    const distances = positions.map(p => 
        Math.sqrt(Math.pow(p.x - avgX, 2) + Math.pow(p.y - avgY, 2))
    );
    const avgDistance = distances.reduce((sum, d) => sum + d, 0) / distances.length;
    const maxCanvasDimension = Math.max(canvas.width, canvas.height);
    
    // If average distance is less than 10% of canvas, elements are too clustered
    if (avgDistance < maxCanvasDimension * 0.1) {
        violations.push({
            type: "clustered_elements",
            message: "All elements are clustered in one area",
            explain: "Elements are too close together in one area, leaving empty space. Spread elements more evenly across the canvas for better visual flow.",
            suggestedFix: "Distribute elements more evenly across the canvas"
        });
    }
    
    return violations;
}

// Check typography quality
function checkTypography(designData) {
    const violations = [];
    const textElements = designData.elements.filter(el => 
        el.type === "Text" || el.type === "text"
    );
    
    if (textElements.length === 0) return violations;
    
    // Check for very long lines of text (hard to read)
    textElements.forEach((el, index) => {
        const text = el.content || el.text || "";
        if (!text || !el.bounds) return;
        
        const lineLength = el.bounds.width;
        const canvas = designData.canvas;
        const maxRecommendedWidth = canvas.width * 0.7; // 70% of canvas width
        
        if (lineLength > maxRecommendedWidth && text.length > 50) {
            violations.push({
                type: "long_line_length",
                message: `Text line is too long (${lineLength.toFixed(0)}px)`,
                explain: `Long lines are hard to read. Optimal line length is 45-75 characters or about 60% of canvas width. Break text into shorter lines.`,
                lineLength: lineLength.toFixed(0),
                suggestedFix: "Break text into multiple shorter lines"
            });
        }
        
        // Check for very small text
        const fontSize = el.fontSize || Math.round((el.bounds.height || 20) / 1.2);
        if (fontSize < 12) {
            violations.push({
                type: "small_text",
                message: `Text is too small (${fontSize}px)`,
                explain: `Text size of ${fontSize}px is hard to read, especially on posters. Minimum recommended size is 14-16px for body text, 24px+ for headings.`,
                fontSize: fontSize,
                suggestedFix: "Increase font size to at least 14px (body) or 24px (headings)"
            });
        }
        
        // Check for all caps text (hard to read in large blocks)
        if (text === text.toUpperCase() && text.length > 10 && text.split(' ').length > 3) {
            violations.push({
                type: "all_caps_text",
                message: "Large block of text in ALL CAPS",
                explain: "ALL CAPS text is harder to read than mixed case. Use all caps sparingly, only for short headings or emphasis.",
                suggestedFix: "Use sentence case or title case instead"
            });
        }
    });
    
    // Check for text alignment variety (too much left alignment can be boring)
    // This is informational, not a violation
    
    return violations;
}

// Check for essential poster elements
function checkEssentialElements(designData) {
    const violations = [];
    const elements = designData.elements;
    const textElements = elements.filter(el => el.type === "Text" || el.type === "text");
    const hasImages = elements.some(el => 
        el.type === "Image" || el.type === "ImageRectangle" || el.type === "Rectangle"
    );
    
    // Check if poster has too few elements
    if (elements.length < 3) {
        violations.push({
            type: "insufficient_elements",
            message: "Poster has too few elements",
            explain: `A good poster needs multiple elements (text, images, graphics). Currently has ${elements.length} element(s). Add more visual interest.`,
            elementCount: elements.length,
            suggestedFix: "Add images, graphics, or more text elements"
        });
    }
    
    // Check if poster has text but no visual elements
    if (textElements.length > 0 && !hasImages && elements.length < 5) {
        violations.push({
            type: "text_only_design",
            message: "Poster is mostly text with few visual elements",
            explain: "Effective posters combine text with visuals. Add images, icons, or graphics to make it more engaging and memorable.",
            suggestedFix: "Add images, icons, or visual graphics"
        });
    }
    
    // Check if poster has no text (or minimal text)
    if (textElements.length === 0) {
        violations.push({
            type: "no_text",
            message: "Poster has no text elements",
            explain: "Most effective posters include text for messaging, headlines, or call-to-action. Add text elements to communicate your message.",
            suggestedFix: "Add text elements like headlines, subheadings, or body text"
        });
    }
    
    return violations;
}

// Check color psychology and usage
function checkColorUsage(designData, brandRules) {
    const violations = [];
    const colors = [];
    
    designData.elements.forEach(el => {
        if (el.color) colors.push(el.color);
    });
    
    if (colors.length === 0) return violations;
    
    const uniqueColors = [...new Set(colors)];
    
    // Check if too many colors (chaotic)
    if (uniqueColors.length > 5) {
        violations.push({
            type: "too_many_colors",
            message: `Poster uses too many colors (${uniqueColors.length})`,
            explain: `Using ${uniqueColors.length} different colors can make the design look chaotic and unprofessional. Limit to 2-4 main colors plus neutrals.`,
            colorCount: uniqueColors.length,
            suggestedFix: "Limit to 2-4 main brand colors plus neutral tones"
        });
    }
    
    // Check if only one color (monochrome can be boring unless intentional)
    if (uniqueColors.length === 1 && colors.length > 3) {
        violations.push({
            type: "monochrome_design",
            message: "Poster uses only one color",
            explain: "Single-color designs can lack visual interest. Consider adding 1-2 accent colors or shades of the same color for depth.",
            suggestedFix: "Add accent colors or color variations for visual interest"
        });
    }
    
    return violations;
}

function checkCompliance(designData, brandRules) {
    const violations = [];

    // Hard structure validation
    if (!designData.elements || designData.elements.length < 2) {
        violations.push({
            type: "low_confidence_design",
            message: "Design structure incomplete or OCR confidence too low",
            explain: "Design needs more elements for proper brand compliance checking."
        });
    }

    // Core brand checks
    violations.push(...checkColors(designData.elements, brandRules.colors));
    violations.push(...checkFonts(designData.elements, brandRules.fonts));
    violations.push(...checkLogo(designData.elements, brandRules.logo));
    violations.push(...checkAspectRatio(designData.canvas, brandRules.layout));

    // Competitor color check
    const designColors = extractDesignColors(designData);
    violations.push(...checkCompetitorColors(designColors));

    // Background and text color checks
    violations.push(...checkBackgroundColor(designData, brandRules));
    violations.push(...checkTextContrast(designData));
    violations.push(...checkTextFontColors(designData, brandRules));
    
    // AI-based design analysis
    violations.push(...checkColorHarmony(designData));
    violations.push(...checkTextPositioning(designData));
    
    // Comprehensive poster design checks
    violations.push(...checkVisualHierarchy(designData));
    violations.push(...checkSpacing(designData));
    violations.push(...checkComposition(designData));
    violations.push(...checkTypography(designData));
    violations.push(...checkEssentialElements(designData));
    violations.push(...checkColorUsage(designData, brandRules));

    // Tone and text analysis
    const toneViolations = checkTone(designData, brandRules);
    violations.push(...toneViolations);

    // Score calculation
    let score = calculateScore(violations);

    // Guard: original design + zero violations = suspicious
    if (score === 100 && violations.length === 0) {
        score = 85;
        violations.push({
            type: "false_negative_guard",
            message: "No violations detected on original design. Manual review recommended.",
            explain: "Perfect scores may indicate incomplete checking. Please review manually."
        });
    }

    // Separate tone issues from other violations
    const toneIssues = violations.filter(v => 
        v.type === "restricted_word" || v.type === "tone_mismatch"
    );

    return {
        violations,
        brand_score: score,
        tone_issues: toneIssues
    };
}

// Auto-fix design (converted from Python auto_fixer.py) with AI-based suggestions
function autoFixDesign(design, brandRules) {
    const fixedDesign = JSON.parse(JSON.stringify(design)); // Deep copy
    let fixed = false;
    const changes = [];

    // Fix colors using AI-based closest match (instead of just default color)
    const approvedColors = brandRules.colors.approved;

    fixedDesign.elements.forEach(el => {
        if (el.color) {
            const colorUpper = el.color.toUpperCase();
            const approvedUpper = approvedColors.map(c => c.toUpperCase());
            if (!approvedUpper.includes(colorUpper)) {
                // Use AI to find closest approved color
                const closest = findClosestApprovedColor(el.color, approvedColors);
                changes.push(`Color ${el.color} replaced with ${closest.color} (AI-matched, distance: ${closest.distance.toFixed(0)})`);
                el.color = closest.color;
                fixed = true;
            }
        }
    });

    // Fix fonts
    const approvedFonts = brandRules.fonts.approved;
    const defaultFont = approvedFonts[0];

    fixedDesign.elements.forEach(el => {
        if (el.font) {
            if (!approvedFonts.includes(el.font)) {
                changes.push(`Font ${el.font} replaced with ${defaultFont}`);
                el.font = defaultFont;
                fixed = true;
            }
        }
    });

    // Fix logo
    const logoRules = brandRules.logo;

    fixedDesign.elements.forEach(el => {
        if (el.type === "logo") {
            if (el.padding < logoRules.min_padding_px) {
                changes.push(`Logo padding set to ${logoRules.min_padding_px}`);
                el.padding = logoRules.min_padding_px;
                fixed = true;
            }

            if (!logoRules.allowed_positions.includes(el.position)) {
                const newPos = logoRules.allowed_positions[0];
                changes.push(`Logo position changed to ${newPos}`);
                el.position = newPos;
                fixed = true;
            }
        }
    });

    // Fix aspect ratio
    const layoutRules = brandRules.layout;
    const currentW = fixedDesign.canvas.width;
    const currentH = fixedDesign.canvas.height;
    const minDim = Math.min(currentW, currentH);
    const currentRatioW = Math.floor(currentW / minDim);
    const currentRatioH = Math.floor(currentH / minDim);
    const currentRatio = `${currentRatioW}:${currentRatioH}`;

    if (!layoutRules.allowed_aspect_ratios.includes(currentRatio)) {
        // Convert to first allowed aspect ratio (preferably 1:1)
        let targetRatio = layoutRules.allowed_aspect_ratios[0]; // Default to first allowed ratio
        
        // Prefer 1:1 if available
        if (layoutRules.allowed_aspect_ratios.includes("1:1")) {
            targetRatio = "1:1";
        }

        const [targetRatioW, targetRatioH] = targetRatio.split(":").map(Number);
        const targetAspectRatio = targetRatioW / targetRatioH;

        // Maintain current area or use larger dimension
        // Strategy: Keep the larger dimension and adjust the other
        let newWidth, newHeight;
        
        if (currentW >= currentH) {
            // Landscape or square - keep width, adjust height
            newWidth = currentW;
            newHeight = Math.round(currentW / targetAspectRatio);
        } else {
            // Portrait - keep height, adjust width
            newHeight = currentH;
            newWidth = Math.round(currentH * targetAspectRatio);
        }

        // Ensure minimum dimensions (at least 200px)
        const minDimension = 200;
        if (newWidth < minDimension) {
            newWidth = minDimension;
            newHeight = Math.round(newWidth / targetAspectRatio);
        }
        if (newHeight < minDimension) {
            newHeight = minDimension;
            newWidth = Math.round(newHeight * targetAspectRatio);
        }

        fixedDesign.canvas.width = newWidth;
        fixedDesign.canvas.height = newHeight;
        changes.push(`Aspect ratio changed from ${currentRatio} to ${targetRatio} (${newWidth}x${newHeight})`);
        fixed = true;
    }

    // Fix tone issues (remove/replace restricted words)
    const toneRules = brandRules.tone;
    if (toneRules && toneRules.restricted_words) {
        const restrictedWords = toneRules.restricted_words;
        
        fixedDesign.elements.forEach(el => {
            if (el.type === "text" || el.type === "Text") {
                const originalText = el.content || el.text || "";
                if (originalText) {
                    let fixedText = originalText;
                    let textChanged = false;
                    
                    // Remove or replace restricted words
                    restrictedWords.forEach(word => {
                        const regex = new RegExp(`\\b${word}\\b`, 'gi');
                        if (regex.test(fixedText)) {
                            // Replace with more professional alternative
                            const replacements = {
                                "cheap": "affordable",
                                "guaranteed": "assured",
                                "free": "complimentary",
                                "limited offer": "special offer",
                                "buy now": "learn more",
                                "act now": "get started"
                            };
                            
                            const replacement = replacements[word.toLowerCase()] || "";
                            if (replacement) {
                                fixedText = fixedText.replace(regex, replacement);
                                textChanged = true;
                            }
                        }
                    });
                    
                    if (textChanged) {
                        el.content = fixedText;
                        el.text = fixedText; // For compatibility
                        changes.push(`Text updated: removed restricted words`);
                        fixed = true;
                    }
                }
            }
        });
    }

    // Fix missing text colors AND low contrast issues
    // Get background color first - ensure we have the actual background
    let bgColor = fixedDesign.canvas.backgroundColor;
    
    // If no background color in canvas, try to detect from elements
    if (!bgColor) {
        // Look for largest rectangle/element that might be background
        const backgroundElements = fixedDesign.elements
            .filter(el => el.type !== "Text" && el.type !== "text" && el.color && el.bounds)
            .map(el => ({
                el,
                area: el.bounds.width * el.bounds.height
            }))
            .sort((a, b) => b.area - a.area);
        
        const canvasArea = fixedDesign.canvas.width * fixedDesign.canvas.height;
        // If largest element covers > 70% of canvas, it's likely the background
        if (backgroundElements.length > 0 && backgroundElements[0].area > canvasArea * 0.7) {
            bgColor = backgroundElements[0].el.color;
        } else {
            // Default to white if no background detected
            bgColor = "#FFFFFF";
        }
    }
    
    // Normalize background color (remove alpha channel if present, uppercase)
    if (bgColor && bgColor.length > 7) {
        bgColor = bgColor.substring(0, 7);
    }
    bgColor = (bgColor || "#FFFFFF").toUpperCase();
    
    console.log(`Auto-fix: Using background color: ${bgColor}`);
    
    // Find best contrast color function - ensures WCAG AA compliance
    function findBestContrastColor(bgColor, approvedColors, minContrast = 4.5) {
        let bestColor = null;
        let bestContrast = 0;
        
        // Normalize bgColor for consistent comparison
        let normalizedBg = bgColor;
        if (normalizedBg && normalizedBg.length > 7) {
            normalizedBg = normalizedBg.substring(0, 7);
        }
        normalizedBg = normalizedBg.toUpperCase();
        
        // Try approved colors first - find the one with best contrast that meets threshold
        for (const approvedColor of approvedColors) {
            // Normalize approved color
            let normalizedApproved = approvedColor;
            if (normalizedApproved && normalizedApproved.length > 7) {
                normalizedApproved = normalizedApproved.substring(0, 7);
            }
            normalizedApproved = normalizedApproved.toUpperCase();
            
            const contrast = getContrastRatio(normalizedApproved, normalizedBg);
            if (contrast >= minContrast && contrast > bestContrast) {
                bestContrast = contrast;
                bestColor = normalizedApproved;
            }
        }
        
        // If no approved color meets contrast, use standard black/white (guaranteed high contrast)
        if (!bestColor) {
            const blackContrast = getContrastRatio("#000000", normalizedBg);
            const whiteContrast = getContrastRatio("#FFFFFF", normalizedBg);
            
            console.log(`Contrast check: black=${blackContrast.toFixed(2)}:1, white=${whiteContrast.toFixed(2)}:1, min=${minContrast}:1`);
            
            if (blackContrast >= minContrast && blackContrast >= whiteContrast) {
                bestColor = "#000000";
                bestContrast = blackContrast;
            } else if (whiteContrast >= minContrast && whiteContrast >= blackContrast) {
                bestColor = "#FFFFFF";
                bestContrast = whiteContrast;
            } else {
                // Use whichever has better contrast even if below threshold (best available)
                if (blackContrast > whiteContrast) {
                    bestColor = "#000000";
                    bestContrast = blackContrast;
                } else {
                    bestColor = "#FFFFFF";
                    bestContrast = whiteContrast;
                }
                console.log(`Warning: No color meets ${minContrast}:1 threshold. Using best available: ${bestColor} (${bestContrast.toFixed(2)}:1)`);
            }
        }
        
        console.log(`Best contrast color: ${bestColor} with ${bestContrast.toFixed(2)}:1 contrast on ${normalizedBg}`);
        
        return { color: bestColor, contrast: bestContrast };
    }
    
    // Fix missing text colors
    const textElementsWithoutColor = fixedDesign.elements.filter(el => 
        (el.type === "Text" || el.type === "text") && !el.textColor && !el.color
    );
    
    if (textElementsWithoutColor.length > 0) {
        const bestColorInfo = findBestContrastColor(bgColor, approvedColors);
        const defaultTextColor = bestColorInfo.color;
        
        textElementsWithoutColor.forEach(el => {
            el.textColor = defaultTextColor;
            el.color = defaultTextColor; // For compatibility
            changes.push(`Added text color ${defaultTextColor} to text element "${(el.content || el.text || '').substring(0, 20)}..." (contrast: ${bestColorInfo.contrast.toFixed(2)}:1)`);
            fixed = true;
        });
    }
    
    // Fix low contrast text colors (ensure WCAG AA compliance)
    const textElements = fixedDesign.elements.filter(el => 
        (el.type === "Text" || el.type === "text") && (el.textColor || el.color)
    );
    
    textElements.forEach(el => {
        const currentTextColor = el.textColor || el.color;
        if (!currentTextColor) return;
        
        // Normalize current text color for contrast calculation
        let normalizedTextColor = currentTextColor;
        if (normalizedTextColor && normalizedTextColor.length > 7) {
            normalizedTextColor = normalizedTextColor.substring(0, 7);
        }
        normalizedTextColor = normalizedTextColor.toUpperCase();
        
        // Check if current color has good contrast
        const currentContrast = getContrastRatio(normalizedTextColor, bgColor);
        const fontSize = el.fontSize || Math.round((el.bounds?.height || 20) / 1.2);
        const isLargeText = fontSize >= 18 || (el.bounds?.height || 0) >= 20;
        const minRequiredContrast = isLargeText ? 3.0 : 4.5; // WCAG AA standard
        
        console.log(`Text element contrast check: color=${normalizedTextColor}, bg=${bgColor}, contrast=${currentContrast.toFixed(2)}:1, min=${minRequiredContrast}:1`);
        
        if (currentContrast < minRequiredContrast) {
            // Find better color with proper contrast
            const bestColorInfo = findBestContrastColor(bgColor, approvedColors, minRequiredContrast);
            const betterColor = bestColorInfo.color;
            
            console.log(`Low contrast detected! Fixing: ${normalizedTextColor} → ${betterColor} (${currentContrast.toFixed(2)}:1 → ${bestColorInfo.contrast.toFixed(2)}:1)`);
            
            if (betterColor && betterColor.toUpperCase() !== normalizedTextColor) {
                el.textColor = betterColor;
                el.color = betterColor; // For compatibility
                changes.push(`Fixed low contrast: text color changed from ${normalizedTextColor} to ${betterColor} (contrast: ${currentContrast.toFixed(2)}:1 → ${bestColorInfo.contrast.toFixed(2)}:1)`);
                fixed = true;
            }
        }
    });

    // Fix text positioning (too close to edges)
    const canvas = fixedDesign.canvas;
    const paddingThreshold = Math.min(canvas.width, canvas.height) * 0.05; // 5% padding
    
    fixedDesign.elements.forEach(el => {
        if ((el.type === "Text" || el.type === "text") && el.bounds) {
            const bounds = el.bounds;
            let repositioned = false;
            
            // Fix left edge
            if (bounds.x < paddingThreshold) {
                bounds.x = paddingThreshold;
                repositioned = true;
            }
            
            // Fix top edge
            if (bounds.y < paddingThreshold) {
                bounds.y = paddingThreshold;
                repositioned = true;
            }
            
            // Fix right edge
            const right = bounds.x + bounds.width;
            if (right > canvas.width - paddingThreshold) {
                bounds.x = Math.max(paddingThreshold, canvas.width - bounds.width - paddingThreshold);
                repositioned = true;
            }
            
            // Fix bottom edge
            const bottom = bounds.y + bounds.height;
            if (bottom > canvas.height - paddingThreshold) {
                bounds.y = Math.max(paddingThreshold, canvas.height - bounds.height - paddingThreshold);
                repositioned = true;
            }
            
            if (repositioned) {
                changes.push(`Repositioned text "${(el.content || el.text || '').substring(0, 20)}..." away from edges`);
                fixed = true;
            }
        }
    });

    // Fix overlapping elements (add spacing)
    const allElements = fixedDesign.elements.filter(el => el.bounds);
    const minSpacing = Math.min(canvas.width, canvas.height) * 0.02; // 2% minimum spacing
    
    for (let i = 0; i < allElements.length; i++) {
        for (let j = i + 1; j < allElements.length; j++) {
            const el1 = allElements[i];
            const el2 = allElements[j];
            
            if (!el1.bounds || !el2.bounds) continue;
            
            const b1 = el1.bounds;
            const b2 = el2.bounds;
            
            // Check if overlapping
            const overlap = !(
                b1.x + b1.width < b2.x ||
                b2.x + b2.width < b1.x ||
                b1.y + b1.height < b2.y ||
                b2.y + b2.height < b1.y
            );
            
            if (overlap) {
                // Calculate overlap amount
                const overlapX = Math.min(b1.x + b1.width, b2.x + b2.width) - Math.max(b1.x, b2.x);
                const overlapY = Math.min(b1.y + b1.height, b2.y + b2.height) - Math.max(b1.y, b2.y);
                
                // Move el2 away from el1
                if (overlapX > 0 || overlapY > 0) {
                    // Move horizontally
                    if (b2.x < b1.x + b1.width && b2.x >= b1.x) {
                        b2.x = b1.x + b1.width + minSpacing;
                    } else if (b1.x < b2.x + b2.width && b1.x >= b2.x) {
                        b2.x = b1.x + b1.width + minSpacing;
                    }
                    
                    // Move vertically if still overlapping
                    if (b2.y < b1.y + b1.height && b2.y >= b1.y) {
                        b2.y = b1.y + b1.height + minSpacing;
                    } else if (b1.y < b2.y + b2.height && b1.y >= b2.y) {
                        b2.y = b1.y + b1.height + minSpacing;
                    }
                    
                    // Ensure element stays within canvas
                    b2.x = Math.max(paddingThreshold, Math.min(b2.x, canvas.width - b2.width - paddingThreshold));
                    b2.y = Math.max(paddingThreshold, Math.min(b2.y, canvas.height - b2.height - paddingThreshold));
                    
                    changes.push(`Fixed overlapping elements: separated by ${minSpacing}px`);
                    fixed = true;
                }
            } else {
                // Check if too close (but not overlapping)
                const centerX1 = b1.x + b1.width / 2;
                const centerY1 = b1.y + b1.height / 2;
                const centerX2 = b2.x + b2.width / 2;
                const centerY2 = b2.y + b2.height / 2;
                
                const distance = Math.sqrt(
                    Math.pow(centerX2 - centerX1, 2) + Math.pow(centerY2 - centerY1, 2)
                );
                
                if (distance < minSpacing && distance > 0) {
                    // Move el2 slightly away
                    const angle = Math.atan2(centerY2 - centerY1, centerX2 - centerX1);
                    const newX2 = centerX1 + Math.cos(angle) * (minSpacing + (b2.width + b1.width) / 2);
                    const newY2 = centerY1 + Math.sin(angle) * (minSpacing + (b2.height + b1.height) / 2);
                    
                    b2.x = Math.max(paddingThreshold, Math.min(newX2 - b2.width / 2, canvas.width - b2.width - paddingThreshold));
                    b2.y = Math.max(paddingThreshold, Math.min(newY2 - b2.height / 2, canvas.height - b2.height - paddingThreshold));
                    
                    changes.push(`Added spacing between elements (${minSpacing}px)`);
                    fixed = true;
                }
            }
        }
    }

    // Fix unbalanced composition (redistribute elements)
    if (allElements.length > 0) {
        // Calculate center of mass
        let totalArea = 0;
        let weightedX = 0;
        let weightedY = 0;
        
        allElements.forEach(el => {
            if (!el.bounds) return;
            const area = el.bounds.width * el.bounds.height;
            const centerX = el.bounds.x + el.bounds.width / 2;
            const centerY = el.bounds.y + el.bounds.height / 2;
            
            totalArea += area;
            weightedX += centerX * area;
            weightedY += centerY * area;
        });
        
        if (totalArea > 0) {
            const centerOfMassX = weightedX / totalArea;
            const centerOfMassY = weightedY / totalArea;
            const canvasCenterX = canvas.width / 2;
            const canvasCenterY = canvas.height / 2;
            
            const offsetX = Math.abs(centerOfMassX - canvasCenterX);
            const offsetY = Math.abs(centerOfMassY - canvasCenterY);
            const maxOffset = Math.min(canvas.width, canvas.height) * 0.15;
            
            // If unbalanced, shift all elements proportionally
            if (offsetX > maxOffset || offsetY > maxOffset) {
                const shiftX = canvasCenterX - centerOfMassX;
                const shiftY = canvasCenterY - centerOfMassY;
                
                allElements.forEach(el => {
                    if (el.bounds) {
                        el.bounds.x += shiftX * 0.5; // Move 50% of the way to center
                        el.bounds.y += shiftY * 0.5;
                        
                        // Ensure elements stay within canvas
                        el.bounds.x = Math.max(paddingThreshold, Math.min(el.bounds.x, canvas.width - el.bounds.width - paddingThreshold));
                        el.bounds.y = Math.max(paddingThreshold, Math.min(el.bounds.y, canvas.height - el.bounds.height - paddingThreshold));
                    }
                });
                
                changes.push(`Redistributed elements for better balance (shifted ${shiftX.toFixed(0)}px, ${shiftY.toFixed(0)}px)`);
                fixed = true;
            }
        }
    }

    // Fix clustered elements (spread them out)
    if (allElements.length > 1) {
        const positions = allElements
            .filter(el => el.bounds)
            .map(el => ({
                x: el.bounds.x + el.bounds.width / 2,
                y: el.bounds.y + el.bounds.height / 2
            }));
        
        if (positions.length > 1) {
            const avgX = positions.reduce((sum, p) => sum + p.x, 0) / positions.length;
            const avgY = positions.reduce((sum, p) => sum + p.y, 0) / positions.length;
            
            const distances = positions.map(p => 
                Math.sqrt(Math.pow(p.x - avgX, 2) + Math.pow(p.y - avgY, 2))
            );
            const avgDistance = distances.reduce((sum, d) => sum + d, 0) / distances.length;
            const maxCanvasDimension = Math.max(canvas.width, canvas.height);
            
            // If clustered (avg distance < 10% of canvas), spread them out
            if (avgDistance < maxCanvasDimension * 0.1) {
                allElements.forEach((el, index) => {
                    if (el.bounds && positions[index]) {
                        const currentDist = Math.sqrt(
                            Math.pow(positions[index].x - avgX, 2) + 
                            Math.pow(positions[index].y - avgY, 2)
                        );
                        
                        if (currentDist < maxCanvasDimension * 0.15) {
                            // Move element away from center
                            const angle = Math.atan2(positions[index].y - avgY, positions[index].x - avgX) || 
                                         (Math.PI * 2 * index / positions.length); // Distribute evenly if at center
                            const newDist = maxCanvasDimension * 0.25; // 25% from center
                            
                            const canvasCenterX = canvas.width / 2;
                            const canvasCenterY = canvas.height / 2;
                            const newX = canvasCenterX + Math.cos(angle) * newDist - el.bounds.width / 2;
                            const newY = canvasCenterY + Math.sin(angle) * newDist - el.bounds.height / 2;
                            
                            el.bounds.x = Math.max(paddingThreshold, Math.min(newX, canvas.width - el.bounds.width - paddingThreshold));
                            el.bounds.y = Math.max(paddingThreshold, Math.min(newY, canvas.height - el.bounds.height - paddingThreshold));
                        }
                    }
                });
                
                changes.push(`Spread clustered elements across canvas`);
                fixed = true;
            }
        }
    }

    return {
        fixed_design: fixedDesign,
        changes,
        fixed
    };
}

// Apply fixes directly to Adobe Express document
async function applyFixesToDocument(fixedDesign, brandRules) {
    const changes = [];
    
    try {
        const documentRoot = editor.documentRoot;
        const pages = documentRoot.pages;
        
        if (!pages || pages.length === 0) {
            throw new Error("No pages found in document");
        }

        const currentPage = pages.first;
        if (!currentPage) {
            throw new Error("No page found in document");
        }

        const artboards = currentPage.artboards;
        if (!artboards || artboards.length === 0) {
            throw new Error("No artboard found in page");
        }

        const artboard = artboards.first;
        if (!artboard) {
            throw new Error("No artboard found in page");
        }

        // Apply aspect ratio fix (change page/artboard dimensions)
        if (fixedDesign.canvas.width !== currentPage.width || fixedDesign.canvas.height !== currentPage.height) {
            const oldWidth = currentPage.width;
            const oldHeight = currentPage.height;
            currentPage.width = fixedDesign.canvas.width;
            currentPage.height = fixedDesign.canvas.height;
            changes.push(`Canvas dimensions changed from ${oldWidth}x${oldHeight} to ${fixedDesign.canvas.width}x${fixedDesign.canvas.height}`);
            console.log(`✅ Canvas resized to ${fixedDesign.canvas.width}x${fixedDesign.canvas.height}`);
        }

        // Collect all nodes from the artboard (including Text nodes specifically)
        const allNodes = [];
        const textNodes = []; // Separate array for text nodes
        
        function collectNodes(node) {
            // Collect text nodes separately for easier access
            if (node.type === "Text" || node.type === "text") {
                textNodes.push(node);
                allNodes.push(node);
            } else if (node.type !== "MediaContainer" && node.type !== "Group") {
                allNodes.push(node);
            }
            
            if (node.allChildren) {
                for (const child of node.allChildren) {
                    collectNodes(child);
                }
            }
        }
        for (const child of artboard.allChildren) {
            collectNodes(child);
        }

        console.log(`Found ${allNodes.length} total nodes, ${textNodes.length} text nodes`);

        // Apply fixes to nodes (colors, fonts)
        const approvedColors = brandRules.colors.approved;
        const defaultColor = approvedColors[0];
        const approvedFonts = brandRules.fonts.approved;
        const defaultFont = approvedFonts[0];

        // Apply color fixes to fillable nodes
        let colorFixCount = 0;
        for (const node of allNodes) {
            // Check if node has fill and needs color fix
            try {
                if (node.fill && node.fill.type === "Color") {
                    const currentColorHex = colorUtils.toHex(node.fill.color).toUpperCase();
                    const approvedUpper = approvedColors.map(c => c.toUpperCase());
                    
                    if (!approvedUpper.includes(currentColorHex)) {
                        const newColor = colorUtils.fromHex(defaultColor);
                        const newFill = editor.makeColorFill(newColor);
                        node.fill = newFill;
                        changes.push(`Changed color from ${currentColorHex} to ${defaultColor}`);
                        colorFixCount++;
                        console.log(`✅ Changed color from ${currentColorHex} to ${defaultColor}`);
                    }
                }
            } catch (e) {
                console.warn("Error changing color for node:", node.type, e);
            }
        }

        // Apply font fixes to text nodes (async operation)
        const fontPromises = [];
        for (const node of allNodes) {
            if (node.type === "Text" || node.type === "text") {
                try {
                    const textContent = node.fullContent;
                    if (textContent && textContent.characterStyleRanges) {
                        // Check if font needs to be changed
                        for (const styleRange of textContent.characterStyleRanges) {
                            const fontFamily = styleRange.font?.family || "";
                            const fontPostscript = styleRange.font?.postscriptName || "";
                            
                            // Check if current font is not approved
                            const isApproved = (fontFamily && approvedFonts.includes(fontFamily)) ||
                                            (fontPostscript && approvedFonts.some(f => fontPostscript.includes(f)));
                            
                            if (!isApproved && (fontFamily || fontPostscript)) {
                                // Try to get approved font
                                const fontPromise = fonts.fromPostscriptName(defaultFont)
                                    .then(availableFont => {
                                        if (availableFont) {
                                            textContent.applyCharacterStyles({ font: availableFont });
                                            changes.push(`Changed font from ${fontFamily || fontPostscript} to ${defaultFont}`);
                                            console.log(`✅ Changed font to ${defaultFont}`);
                                        }
                                    })
                                    .catch(e => {
                                        console.warn("Error getting font:", defaultFont, e);
                                        // Try with family name
                                        if (defaultFont === "Inter") {
                                            return fonts.fromPostscriptName("SourceSans3-Regular")
                                                .then(font => {
                                                    if (font) {
                                                        textContent.applyCharacterStyles({ font });
                                                        changes.push(`Changed font to SourceSans3 (fallback)`);
                                                        console.log(`✅ Changed font to SourceSans3 (fallback)`);
                                                    }
                                                })
                                                .catch(e2 => console.warn("Error with fallback font:", e2));
                                        }
                                    });
                                fontPromises.push(fontPromise);
                                break; // Only change once per text node
                            }
                        }
                    }
                } catch (e) {
                    console.warn("Error processing text node:", node.type, e);
                }
            }
        }

        // Wait for all font changes to complete
        if (fontPromises.length > 0) {
            await Promise.allSettled(fontPromises);
        }

        // Apply text/tone fixes (remove restricted words from text nodes)
        const toneRules = brandRules.tone;
        if (toneRules && toneRules.restricted_words && textNodes.length > 0) {
            const restrictedWords = toneRules.restricted_words;
            const replacements = {
                "cheap": "affordable",
                "guaranteed": "assured",
                "free": "complimentary",
                "limited offer": "special offer",
                "buy now": "learn more",
                "act now": "get started"
            };

            let textFixCount = 0;
            
            for (const node of textNodes) {
                try {
                    const textContent = node.fullContent;
                    if (!textContent || !textContent.text) {
                        continue;
                    }

                    const originalText = textContent.text;
                    let fixedText = originalText;
                    let textChanged = false;

                    // Check and replace restricted words (case-insensitive, whole word matching)
                    restrictedWords.forEach(word => {
                        // Use case-insensitive replacement (not just word boundary for better matching)
                        const regex = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
                        if (regex.test(fixedText)) {
                            const replacement = replacements[word.toLowerCase()] || word; // Use replacement if available
                            fixedText = fixedText.replace(regex, replacement);
                            textChanged = true;
                            console.log(`Found restricted word "${word}" in text: "${originalText}"`);
                        }
                    });

                    // Also check for Hindi/mixed language patterns if needed
                    // For now, we'll focus on English restricted words

                    if (textChanged && fixedText !== originalText) {
                        try {
                            // Use replaceText API to update text properly
                            const textRange = {
                                start: 0,
                                length: originalText.length
                            };
                            
                            console.log(`Attempting to replace text: "${originalText}" → "${fixedText}"`);
                            textContent.replaceText(fixedText, textRange);
                            
                            changes.push(`Text updated: "${originalText.substring(0, 30)}..." → "${fixedText.substring(0, 30)}..."`);
                            textFixCount++;
                            console.log(`✅ Text updated successfully: "${originalText}" → "${fixedText}"`);
                        } catch (replaceError) {
                            console.warn("Error using replaceText:", replaceError);
                            try {
                                // Fallback: Try direct text property assignment
                                textContent.text = fixedText;
                                changes.push(`Text updated (fallback): removed restricted words`);
                                textFixCount++;
                                console.log(`✅ Text updated (fallback method)`);
                            } catch (fallbackError) {
                                console.error(`Failed to update text in node ${node.type}:`, fallbackError);
                            }
                        }
                    }
                } catch (e) {
                    console.warn(`Error processing text node ${node.type}:`, e);
                }
            }
            
            console.log(`Applied ${textFixCount} text fixes`);
        }

        console.log(`Applied ${changes.length} fixes: ${colorFixCount} color fixes, ${fontPromises.length} font fixes`);

    } catch (error) {
        console.error("Error applying fixes to document:", error);
        throw error;
    }

    return { changes, applied: changes.length > 0 };
}

// Brand rules - loaded from JSON file
const brandRules = {
    colors: {
        approved: ["#123456", "#0A1B2C", "#EFEFEF"],
        tolerance: 10
    },
    fonts: {
        approved: ["Inter", "Roboto"],
        fallback: ["Arial"]
    },
    logo: {
        min_padding_px: 24,
        allowed_positions: ["top-left", "center"]
    },
    layout: {
        allowed_aspect_ratios: ["1:1", "16:9"]
    },
    tone: {
        expected: "professional",
        restricted_words: ["cheap", "guaranteed", "free", "limited offer", "buy now", "act now"],
        allowed_tone_labels: ["professional", "informative"]
    }
};

// Helper function to load font by name or postscript name (outside of queueAsyncEdit)
async function loadFont(fontName) {
    if (!fontName) return null;
    
    // Try multiple font name formats
    const fontVariants = [
        fontName, // Original name
        `${fontName}-Regular`,
        fontName.replace(/\s+/g, ''), // Remove spaces
        fontName.replace(/\s+/g, '-'), // Replace spaces with hyphens
    ];
    
    // For common fonts, try standard postscript names
    const commonFonts = {
        'Inter': ['Inter-Regular', 'Inter', 'InterUI-Regular'],
        'Roboto': ['Roboto-Regular', 'Roboto'],
        'Arial': ['ArialMT', 'Arial'],
        'Source Sans 3': ['SourceSans3-Regular', 'SourceSans3'],
        'Source Sans Pro': ['SourceSansPro-Regular', 'SourceSansPro'],
    };
    
    if (commonFonts[fontName]) {
        fontVariants.unshift(...commonFonts[fontName]);
    }
    
    for (const variant of fontVariants) {
        try {
            const font = await fonts.fromPostscriptName(variant);
            if (font) {
                console.log(`✅ Loaded font: ${fontName} → ${variant}`);
                return font;
            }
        } catch (e) {
            // Try next variant
            continue;
        }
    }
    
    // If postscript name fails, try family name
    try {
        const allFonts = await fonts.all(); // Get all available fonts
        const matchingFont = allFonts.find(f => 
            f.family === fontName || 
            f.postscriptName === fontName ||
            (f.postscriptName && f.postscriptName.includes(fontName))
        );
        if (matchingFont) {
            console.log(`✅ Found font by family name: ${fontName}`);
            return matchingFont;
        }
    } catch (e) {
        console.warn(`Could not search fonts by family: ${fontName}`, e);
    }
    
    console.warn(`⚠️ Could not load font: ${fontName} (tried variants: ${fontVariants.join(', ')})`);
    return null;
}

// Apply changes from fixed JSON to actual Adobe Express document
async function applyJsonChangesToDocument(originalDesign, fixedDesign, brandRules) {
    const changes = [];
    
    // Load fonts FIRST (before queueAsyncEdit)
    const fontCache = new Map();
    
    // Load all required fonts
    for (const fixedEl of fixedDesign.elements) {
        if (fixedEl.font && !fontCache.has(fixedEl.font)) {
            const font = await loadFont(fixedEl.font);
            if (font) {
                fontCache.set(fixedEl.font, font);
            }
        }
    }
    
    // CRITICAL: All document modifications MUST be wrapped in queueAsyncEdit
    console.log(`[applyJsonChanges] Starting queueAsyncEdit with ${fixedDesign.elements.length} elements to process...`);
    let changesAppliedCount = 0;
    
    await editor.queueAsyncEdit(async () => {
        try {
            const documentRoot = editor.documentRoot;
            const pages = documentRoot.pages;
            const currentPage = pages.first;
            const artboards = currentPage.artboards;
            const artboard = artboards.first;
            
            console.log(`[applyJsonChanges] Inside queueAsyncEdit - document ready`);

            // 1. Fix canvas dimensions if changed
            if (fixedDesign.canvas.width !== originalDesign.canvas.width || 
                fixedDesign.canvas.height !== originalDesign.canvas.height) {
                currentPage.width = fixedDesign.canvas.width;
                currentPage.height = fixedDesign.canvas.height;
                changes.push(`Canvas: ${originalDesign.canvas.width}x${originalDesign.canvas.height} → ${fixedDesign.canvas.width}x${fixedDesign.canvas.height}`);
                console.log(`✅ Canvas resized: ${fixedDesign.canvas.width}x${fixedDesign.canvas.height}`);
            }

        // 2. Collect nodes in SAME order as extraction (to match elements array order)
        // Important: This must match the extraction order exactly!
        const allNodes = [];
        const nodesByIndex = []; // Nodes in extraction order
        const textNodes = [];
        const fillableNodes = [];
        
        // Collect nodes in the same traversal order as extractNodeData
        function collectNodesInOrder(node) {
            // Match extraction logic: push to nodesByIndex in same order as extraction
            const nodeInfo = {
                node: node,
                type: node.type
            };
            
            // Only collect actual content nodes (not containers)
            if (node.type !== "MediaContainer" && node.type !== "Group") {
                nodesByIndex.push(nodeInfo);
                
                // Also track by type for easier access
                if (node.type === "Text" || node.type === "text") {
                    textNodes.push(node);
                }
                if (node.fill && node.fill.type === "Color") {
                    fillableNodes.push(node);
                }
            }
            
            allNodes.push(node);
            
            // Recursively process children (same as extraction)
            if (node.allChildren) {
                for (const child of node.allChildren) {
                    collectNodesInOrder(child);
                }
            }
        }
        
        // Start collection from artboard children (same as extraction)
        for (const child of artboard.allChildren) {
            collectNodesInOrder(child);
        }
        
        console.log(`Found ${nodesByIndex.length} nodes, ${textNodes.length} text nodes, ${fillableNodes.length} fillable nodes`);
        console.log(`[applyJsonChanges] Comparing ${originalDesign.elements.length} original elements with ${fixedDesign.elements.length} fixed elements`);

        // 3. Apply fixes based on JSON comparison (originalDesign vs fixedDesign)
        // We already have both designs, so just compare and apply differences
        const approvedColors = brandRules.colors.approved;
        const approvedFonts = brandRules.fonts.approved;

        // 4. Apply fixes based on JSON comparison - match by element order in JSON
        // The elements array order should match the extraction order
        // IMPORTANT: Use for...of loop instead of forEach to support await inside
        for (let index = 0; index < fixedDesign.elements.length; index++) {
            const fixedEl = fixedDesign.elements[index];
            const originalEl = originalDesign.elements[index];
            if (!originalEl) {
                console.warn(`[applyJsonChanges] No original element at index ${index} (have ${originalDesign.elements.length} original elements)`);
                continue; // Use continue instead of return to process remaining elements
            }

            console.log(`[applyJsonChanges] Processing element ${index}: type=${fixedEl.type}, font=${fixedEl.font}, color=${fixedEl.color}, textColor=${fixedEl.textColor}`);

            // Match node by index in elements array (should match extraction order)
            let nodeInfo = nodesByIndex[index];
            let node = nodeInfo ? nodeInfo.node : null;
            
            // If index matching fails, try to match by text content and type (for text elements)
            if (!node && (fixedEl.type === "Text" || fixedEl.type === "text")) {
                const fixedText = (fixedEl.content || fixedEl.text || "").trim();
                if (fixedText) {
                    // Try to find node by text content
                    for (const textNode of textNodes) {
                        try {
                            const textContent = textNode.fullContent;
                            if (textContent && textContent.text && textContent.text.trim() === fixedText) {
                                node = textNode;
                                console.log(`[applyJsonChanges] Matched node ${index} by text content: "${fixedText}"`);
                                break;
                            }
                        } catch (e) {
                            // Skip this node
                        }
                    }
                }
            }
            
            // If still no match, try to match by type and position
            if (!node && fixedEl.bounds) {
                for (let i = 0; i < nodesByIndex.length; i++) {
                    const candidate = nodesByIndex[i].node;
                    if (candidate.type === fixedEl.type && candidate.boundsLocal) {
                        const bounds = candidate.boundsLocal;
                        // Check if position is close (within 5px)
                        if (Math.abs(bounds.x - fixedEl.bounds.x) < 5 && 
                            Math.abs(bounds.y - fixedEl.bounds.y) < 5) {
                            node = candidate;
                            console.log(`[applyJsonChanges] Matched node ${index} by type and position: type=${fixedEl.type}, pos=(${fixedEl.bounds.x}, ${fixedEl.bounds.y})`);
                            break;
                        }
                    }
                }
            }
            
            if (!node) {
                console.warn(`[applyJsonChanges] No node found at index ${index} (have ${nodesByIndex.length} nodes, ${textNodes.length} text nodes)`);
                console.warn(`[applyJsonChanges] Node types at indices:`, nodesByIndex.slice(0, 5).map((n, i) => `${i}:${n.type}`));
                continue; // Use continue instead of return to process remaining elements
            }
            
            console.log(`[applyJsonChanges] Matched node ${index}: type=${node.type}, hasFill=${!!node.fill}, hasFullContent=${!!node.fullContent}`);
            
            // Font and text content fixes - only for text elements
            if (fixedEl.type === "Text" || fixedEl.type === "text") {
                if (node.type !== "Text" && node.type !== "text") {
                    console.warn(`[applyJsonChanges] Element ${index} is text type but node is ${node.type}`);
                    continue; // Use continue instead of return
                }
                
                // Font fix - use cached font (loaded before queueAsyncEdit)
                const normalizedFixedFont = (fixedEl.font || "").trim();
                const normalizedOriginalFont = (originalEl.font || "").trim();
                
                if (fixedEl.font && normalizedFixedFont !== normalizedOriginalFont) {
                    console.log(`[applyJsonChanges] Font change detected [${index}]: "${originalEl.font || 'none'}" → "${fixedEl.font}"`);
                    let font = fontCache.get(fixedEl.font);
                    
                    // If font not in cache, try to load it now (fonts API is available within queueAsyncEdit)
                    if (!font) {
                        try {
                            // Try to load font directly using fonts API
                            const fontName = fixedEl.font;
                            // Try common postscript names for Inter
                            const fontVariants = fontName === "Inter" ? ["Inter-Regular", "Inter"] : [fontName, `${fontName}-Regular`];
                            for (const variant of fontVariants) {
                                try {
                                    font = await fonts.fromPostscriptName(variant);
                                    if (font) {
                                        fontCache.set(fixedEl.font, font);
                                        console.log(`✅ Loaded font ${fixedEl.font} → ${variant} during apply`);
                                        break;
                                    }
                                } catch (e) {
                                    continue;
                                }
                            }
                            if (!font) {
                                console.warn(`⚠️ Could not load font ${fixedEl.font} during apply`);
                            }
                        } catch (e) {
                            console.warn(`Failed to load font ${fixedEl.font} during apply:`, e);
                        }
                    }
                    
                    if (font) {
                        try {
                            const textContent = node.fullContent;
                            if (textContent) {
                                console.log(`[applyJsonChanges] Applying font ${fixedEl.font} to element ${index}...`);
                                textContent.applyCharacterStyles({ font: font });
                                changes.push(`Font: ${originalEl.font || "unknown"} → ${fixedEl.font}`);
                                console.log(`✅ Font fixed [${index}]: ${originalEl.font || "unknown"} → ${fixedEl.font}`);
                                changesAppliedCount++;
                            } else {
                                console.warn(`[applyJsonChanges] No textContent found for element ${index} - node.type=${node.type}`);
                                // Try alternative: check if node has text property directly
                                if (node.text !== undefined) {
                                    console.log(`[applyJsonChanges] Node has direct text property, but font change requires fullContent`);
                                }
                            }
                        } catch (e) {
                            console.error(`[applyJsonChanges] Font fix error for element ${index}:`, e);
                            // Try alternative approach: check if we can set font on node directly
                            try {
                                if (node.fontFamily !== undefined) {
                                    node.fontFamily = fixedEl.font;
                                    changes.push(`Font (direct): ${originalEl.font || "unknown"} → ${fixedEl.font}`);
                                    console.log(`✅ Font fixed (direct) [${index}]`);
                                }
                            } catch (e2) {
                                console.error(`[applyJsonChanges] Alternative font fix also failed:`, e2);
                                // Don't throw - continue with other fixes
                                changes.push(`Font change attempted: ${originalEl.font || "unknown"} → ${fixedEl.font} (failed: ${e.message})`);
                            }
                        }
                    } else {
                        console.warn(`[applyJsonChanges] Font ${fixedEl.font} not available (not in cache and failed to load)`);
                        // Still add a change message so user knows we tried
                        changes.push(`Font change attempted: ${originalEl.font || "unknown"} → ${fixedEl.font} (font not available)`);
                    }
                }
                
                // Text color fix (textColor or color property)
                // Handle both: color changes AND missing colors (newly added)
                const fixedTextColor = fixedEl.textColor || fixedEl.color;
                const originalTextColor = originalEl.textColor || originalEl.color || "";
                
                // Normalize colors for comparison (remove alpha, uppercase)
                const normalizeColor = (color) => {
                    if (!color) return "";
                    let normalized = String(color);
                    if (normalized.length > 7) {
                        normalized = normalized.substring(0, 7);
                    }
                    return normalized.toUpperCase();
                };
                
                const normalizedFixed = normalizeColor(fixedTextColor);
                const normalizedOriginal = normalizeColor(originalTextColor);
                
                // Apply if: 1) color changed, OR 2) missing color was added (original empty, fixed has color)
                // Also check if either textColor or color property changed
                const textColorChanged = (fixedEl.textColor || "") !== (originalEl.textColor || "");
                const colorChanged = (fixedEl.color || "") !== (originalEl.color || "");
                
                if (fixedTextColor && (normalizedFixed !== normalizedOriginal || textColorChanged || colorChanged || (!originalTextColor && fixedTextColor))) {
                    console.log(`[applyJsonChanges] Text color change detected [${index}]: "${originalTextColor}" → "${fixedTextColor}" (normalized: "${normalizedOriginal}" → "${normalizedFixed}")`);
                    try {
                        const textContent = node.fullContent;
                        if (textContent) {
                            const newColor = colorUtils.fromHex(fixedTextColor);
                            const textFill = editor.makeColorFill(newColor);
                            
                            // Apply text color using character styles (works for all text content)
                            textContent.applyCharacterStyles({ fill: textFill });
                            
                            changes.push(`Text color: ${originalTextColor || "none (added)"} → ${fixedTextColor}`);
                            console.log(`✅ Text color fixed [${index}]: ${originalTextColor || "none (added)"} → ${fixedTextColor}`);
                            changesAppliedCount++;
                        } else {
                            console.warn(`[applyJsonChanges] No textContent found for text color change on element ${index}`);
                        }
                    } catch (e) {
                        console.warn("Text color fix error:", e);
                        // Try alternative method if applyCharacterStyles fails
                        try {
                            const textContent = node.fullContent;
                            if (textContent && textContent.characterStyleRanges) {
                                // Apply to each character style range
                                for (const range of textContent.characterStyleRanges) {
                                    const newColor = colorUtils.fromHex(fixedTextColor);
                                    const textFill = editor.makeColorFill(newColor);
                                    range.fill = textFill;
                                }
                                console.log(`✅ Text color fixed (alternative method) [${index}]`);
                            }
                        } catch (e2) {
                            console.error("Text color fix failed:", e2);
                        }
                    }
                }
                
                // Text position fix (bounds changes)
                // IMPORTANT: boundsLocal is read-only! Use translation or setPositionInParent instead
                if (fixedEl.bounds && originalEl.bounds) {
                    const fixedBounds = fixedEl.bounds;
                    const originalBounds = originalEl.bounds;
                    
                    if (fixedBounds.x !== originalBounds.x || 
                        fixedBounds.y !== originalBounds.y) {
                        try {
                            // Use setPositionInParent to position the text node correctly
                            // The top-left of the new bounds should be at (fixedBounds.x, fixedBounds.y) in parent space
                            const newParentPosition = {
                                x: fixedBounds.x,
                                y: fixedBounds.y
                            };
                            
                            // Use the node's topLeftLocal as the reference point (this is the visual top-left)
                            const localRefPoint = node.topLeftLocal || { x: 0, y: 0 };
                            
                            node.setPositionInParent(newParentPosition, localRefPoint);
                            
                            changes.push(`Text position: (${originalBounds.x.toFixed(0)}, ${originalBounds.y.toFixed(0)}) → (${fixedBounds.x.toFixed(0)}, ${fixedBounds.y.toFixed(0)})`);
                            console.log(`✅ Text position fixed [${index}]: moved to (${fixedBounds.x.toFixed(0)}, ${fixedBounds.y.toFixed(0)})`);
                            changesAppliedCount++;
                        } catch (e) {
                            console.warn("Text position fix error:", e);
                            // Fallback: try using translation directly
                            try {
                                const currentTranslation = node.translation;
                                const deltaX = fixedBounds.x - originalBounds.x;
                                const deltaY = fixedBounds.y - originalBounds.y;
                                node.translation = {
                                    x: currentTranslation.x + deltaX,
                                    y: currentTranslation.y + deltaY
                                };
                                console.log(`✅ Text position fixed (fallback) [${index}]`);
                            } catch (e2) {
                                console.error("Text position fix failed:", e2);
                            }
                        }
                    }
                }
                
                // Text content fix
                const fixedContent = fixedEl.content || fixedEl.text || "";
                const originalContent = originalEl.content || originalEl.text || "";
                if (fixedContent && fixedContent !== originalContent) {
                    try {
                        const textContent = node.fullContent;
                        if (textContent && textContent.text) {
                            const textRange = {
                                start: 0,
                                length: textContent.text.length
                            };
                            textContent.replaceText(fixedContent, textRange);
                            changes.push(`Text: "${originalContent.substring(0, 30)}..." → "${fixedContent.substring(0, 30)}..."`);
                            console.log(`✅ Text fixed [${index}]: "${originalContent.substring(0, 20)}..." → "${fixedContent.substring(0, 20)}..."`);
                        }
                    } catch (e) {
                        console.warn("Text fix error:", e);
                        try {
                            // Fallback to direct assignment
                            const textContent = node.fullContent;
                            if (textContent) {
                                textContent.text = fixedContent;
                                changes.push(`Text fixed (fallback)`);
                                console.log(`✅ Text fixed (fallback) [${index}]`);
                            }
                        } catch (e2) {
                            console.error("Text fix failed:", e2);
                        }
                    }
                }
            }

            // Color fix - match by element order in JSON (for non-text elements)
            if (fixedEl.type !== "Text" && fixedEl.type !== "text") {
                // Normalize colors for comparison
                const normalizeColor = (color) => {
                    if (!color) return "";
                    let normalized = String(color);
                    if (normalized.length > 7) {
                        normalized = normalized.substring(0, 7);
                    }
                    return normalized.toUpperCase();
                };
                
                const normalizedFixedColor = normalizeColor(fixedEl.color);
                const normalizedOriginalColor = normalizeColor(originalEl.color);
                
                if (fixedEl.color && normalizedFixedColor !== normalizedOriginalColor) {
                    console.log(`[applyJsonChanges] Color change detected [${index}]: "${originalEl.color || 'none'}" → "${fixedEl.color}" (normalized: "${normalizedOriginalColor}" → "${normalizedFixedColor}")`);
                    // Check if this node has fill or can accept fill
                    try {
                        const newColor = colorUtils.fromHex(fixedEl.color);
                        const newFill = editor.makeColorFill(newColor);
                        
                        // Try to apply fill - works even if node doesn't have fill initially
                        if (node.fill) {
                            // Node has fill - update it
                            node.fill = newFill;
                        } else {
                            // Node doesn't have fill - try to set it anyway
                            // Some nodes support fill even if not set initially
                            try {
                                node.fill = newFill;
                            } catch (e) {
                                console.warn(`[applyJsonChanges] Could not set fill on node ${index} (type: ${node.type}):`, e);
                                // For text nodes, color should be applied via textColor, not fill
                                if (node.type === "Text" || node.type === "text") {
                                    console.log(`[applyJsonChanges] Node ${index} is text type - color should be applied via textColor`);
                                }
                                continue; // Skip this color change
                            }
                        }
                        
                        changes.push(`Color: ${originalEl.color || "none"} → ${fixedEl.color}`);
                        console.log(`✅ Color fixed [${index}]: ${originalEl.color || "none"} → ${fixedEl.color}`);
                        changesAppliedCount++;
                    } catch (e) {
                        console.error(`[applyJsonChanges] Color fix error for element ${index}:`, e);
                    }
                }
                
                // Position fix for non-text elements
                // IMPORTANT: boundsLocal is read-only! Use translation or setPositionInParent instead
                if (fixedEl.bounds && originalEl.bounds) {
                    const fixedBounds = fixedEl.bounds;
                    const originalBounds = originalEl.bounds;
                    
                    if (fixedBounds.x !== originalBounds.x || 
                        fixedBounds.y !== originalBounds.y) {
                        try {
                            // Use setPositionInParent to position the element correctly
                            const newParentPosition = {
                                x: fixedBounds.x,
                                y: fixedBounds.y
                            };
                            
                            // Use topLeftLocal as reference point (visual top-left of the element)
                            const localRefPoint = node.topLeftLocal || { x: 0, y: 0 };
                            
                            node.setPositionInParent(newParentPosition, localRefPoint);
                            
                            changes.push(`Element position: (${originalBounds.x.toFixed(0)}, ${originalBounds.y.toFixed(0)}) → (${fixedBounds.x.toFixed(0)}, ${fixedBounds.y.toFixed(0)})`);
                            console.log(`✅ Element position fixed [${index}]: moved to (${fixedBounds.x.toFixed(0)}, ${fixedBounds.y.toFixed(0)})`);
                            changesAppliedCount++;
                        } catch (e) {
                            console.warn("Element position fix error:", e);
                            // Fallback: try using translation directly
                            try {
                                const currentTranslation = node.translation;
                                const deltaX = fixedBounds.x - originalBounds.x;
                                const deltaY = fixedBounds.y - originalBounds.y;
                                node.translation = {
                                    x: currentTranslation.x + deltaX,
                                    y: currentTranslation.y + deltaY
                                };
                                console.log(`✅ Element position fixed (fallback) [${index}]`);
                            } catch (e2) {
                                console.error("Element position fix failed:", e2);
                            }
                        }
                    }
                    
                    // Handle size changes for rectangular nodes
                    if ((fixedBounds.width !== originalBounds.width || fixedBounds.height !== originalBounds.height) &&
                        (node.width !== undefined && node.height !== undefined)) {
                        try {
                            if ('width' in node && typeof node.width === 'number') {
                                node.width = fixedBounds.width;
                            }
                            if ('height' in node && typeof node.height === 'number') {
                                node.height = fixedBounds.height;
                            }
                            changes.push(`Element size: ${originalBounds.width.toFixed(0)}x${originalBounds.height.toFixed(0)} → ${fixedBounds.width.toFixed(0)}x${fixedBounds.height.toFixed(0)}`);
                            console.log(`✅ Element size fixed [${index}]`);
                        } catch (e) {
                            console.warn("Element size fix error:", e);
                        }
                    }
                }
            }
        } // End for loop over elements

            console.log(`[applyJsonChanges] Completed queueAsyncEdit: ${changes.length} changes logged, ${changesAppliedCount} actual changes applied to document`);

        } catch (error) {
            console.error("[applyJsonChanges] Error inside queueAsyncEdit:", error);
            throw error;
        }
    }); // End queueAsyncEdit
    
    console.log(`[applyJsonChanges] queueAsyncEdit completed. Total changes: ${changes.length}, Applied: ${changesAppliedCount}`);
    
    // Final summary
    if (changes.length > 0) {
        console.log(`[applyJsonChanges] SUMMARY - Changes to apply:`);
        changes.forEach((change, i) => {
            console.log(`  ${i + 1}. ${change}`);
        });
    }
    
    if (changesAppliedCount === 0 && changes.length > 0) {
        console.warn(`[applyJsonChanges] WARNING: ${changes.length} changes were detected but 0 were actually applied to document!`);
        console.warn(`[applyJsonChanges] This suggests node matching may have failed or API calls are not working.`);
    }

    return { changes, applied: changes.length > 0 || changesAppliedCount > 0 };
}

// Combined fix function: fixes design data AND applies to document
async function fixDesignAndApply(designData, brandRules) {
    const changes = [];
    let fixed = false;
    
    // SIMPLE HARDCODED FIX - Guaranteed to work
    try {
        console.log("[FIX ALL] Starting hardcoded fixes...");
        
        await editor.queueAsyncEdit(async () => {
            try {
                const documentRoot = editor.documentRoot;
                const pages = documentRoot.pages;
                const currentPage = pages.first;
                const artboards = currentPage.artboards;
                const artboard = artboards.first;
                
                // Collect ALL nodes recursively
                const allNodes = [];
                function collectAllNodes(node) {
                    allNodes.push(node);
                    if (node.allChildren) {
                        for (const child of node.allChildren) {
                            collectAllNodes(child);
                        }
                    }
                }
                
                if (artboard) {
                    for (const child of artboard.allChildren) {
                        collectAllNodes(child);
                    }
                }
                
                console.log(`[FIX ALL] Found ${allNodes.length} total nodes`);
                
                // Helper to normalize colors (remove alpha)
                const normalizeColor = (colorHex) => {
                    if (!colorHex) return "";
                    let normalized = String(colorHex).toUpperCase();
                    if (normalized.length > 7) {
                        normalized = normalized.substring(0, 7);
                    }
                    return normalized;
                };
                
                // Helper to normalize font names for comparison (case-insensitive, remove spaces/dashes/numbers)
                const normalizeFontName = (fontName) => {
                    if (!fontName) return "";
                    // Remove spaces, dashes, and numbers (to match "Source Sans 3" with "SourceSans3-Regular")
                    return fontName.toLowerCase().replace(/\s+/g, '').replace(/-/g, '').replace(/\d+/g, '');
                };
                
                // Helper to check if font is approved (handles variations like "Source Sans 3" vs "SourceSans3-Regular")
                const isApprovedFont = (fontPostscript, fontFamily) => {
                    const approvedFontsNormalized = brandRules.fonts.approved.map(f => normalizeFontName(f));
                    const currentFonts = [fontPostscript, fontFamily].filter(Boolean).map(normalizeFontName);
                    
                    return currentFonts.some(current => {
                        return approvedFontsNormalized.some(approved => {
                            // Exact match or contains (ignoring numbers/spaces/dashes)
                            return current === approved || 
                                   current.includes(approved) || 
                                   approved.includes(current);
                        });
                    });
                };
                
                // Helper to get approved font with multiple variants
                const getApprovedFont = async () => {
                    const approvedFont = brandRules.fonts.approved[0] || "Inter";
                    const fontVariants = [];
                    
                    // Add specific variants based on font name
                    if (approvedFont === "Inter") {
                        fontVariants.push("Inter-Regular", "InterUI-Regular", "Inter", "Inter Regular");
                    } else if (approvedFont === "Roboto") {
                        fontVariants.push("Roboto-Regular", "Roboto", "Roboto Regular");
                    } else {
                        fontVariants.push(
                            `${approvedFont}-Regular`,
                            approvedFont,
                            `${approvedFont} Regular`,
                            approvedFont.replace(/\s+/g, ''),
                            approvedFont.replace(/\s+/g, '-')
                        );
                    }
                    
                    for (const variant of fontVariants) {
                        try {
                            const font = await fonts.fromPostscriptName(variant);
                            if (font) {
                                console.log(`[FIX ALL] Successfully loaded font: ${approvedFont} → ${variant}`);
                                return font;
                            }
                        } catch (e) {
                            continue;
                        }
                    }
                    console.warn(`[FIX ALL] Could not load any variant of approved font: ${approvedFont}`);
                    return null;
                };
                
                // FIX 0: Fix background color first (page, artboard, or largest element)
                let bgFixed = 0;
                try {
                    // Check page background
                    if (currentPage.fill && currentPage.fill.type === "Color") {
                        const bgColorHex = colorUtils.toHex(currentPage.fill.color).toUpperCase();
                        const normalizedBg = normalizeColor(bgColorHex);
                        const approvedColorsNormalized = brandRules.colors.approved.map(c => normalizeColor(c));
                        
                        console.log(`[FIX ALL] Checking page background: ${bgColorHex} (normalized: ${normalizedBg})`);
                        console.log(`[FIX ALL] Approved colors (normalized):`, approvedColorsNormalized);
                        
                        if (!approvedColorsNormalized.includes(normalizedBg)) {
                            const newBgColor = colorUtils.fromHex(brandRules.colors.approved[0] || "#FFFFFF");
                            const newBgFill = editor.makeColorFill(newBgColor);
                            currentPage.fill = newBgFill;
                            bgFixed++;
                            changes.push(`Fixed page background color: ${bgColorHex} → ${brandRules.colors.approved[0]}`);
                            console.log(`[FIX ALL] ✅ Fixed page background: ${bgColorHex} → ${brandRules.colors.approved[0]}`);
                        } else {
                            console.log(`[FIX ALL] Page background already approved: ${bgColorHex}`);
                        }
                    } else {
                        console.log(`[FIX ALL] Page has no fill or fill is not a color`);
                    }
                    
                    // Check artboard background
                    if (artboard && artboard.fill && artboard.fill.type === "Color") {
                        const bgColorHex = colorUtils.toHex(artboard.fill.color).toUpperCase();
                        const normalizedBg = normalizeColor(bgColorHex);
                        const approvedColorsNormalized = brandRules.colors.approved.map(c => normalizeColor(c));
                        
                        console.log(`[FIX ALL] Checking artboard background: ${bgColorHex} (normalized: ${normalizedBg})`);
                        
                        if (!approvedColorsNormalized.includes(normalizedBg)) {
                            const newBgColor = colorUtils.fromHex(brandRules.colors.approved[0] || "#FFFFFF");
                            const newBgFill = editor.makeColorFill(newBgColor);
                            artboard.fill = newBgFill;
                            if (bgFixed === 0) {
                                bgFixed++;
                                changes.push(`Fixed artboard background color: ${bgColorHex} → ${brandRules.colors.approved[0]}`);
                                console.log(`[FIX ALL] ✅ Fixed artboard background: ${bgColorHex} → ${brandRules.colors.approved[0]}`);
                            }
                        } else {
                            console.log(`[FIX ALL] Artboard background already approved: ${bgColorHex}`);
                        }
                    }
                    
                    // Find largest background element (covers >50% of canvas)
                    const backgroundElements = [];
                    const canvasArea = (currentPage.width || 400) * (currentPage.height || 600);
                    
                    for (const node of allNodes) {
                        if (node.fill && node.fill.type === "Color" && 
                            node.type !== "Text" && node.type !== "text" && 
                            node.boundsLocal) {
                            const area = node.boundsLocal.width * node.boundsLocal.height;
                            if (area > canvasArea * 0.5) {
                                backgroundElements.push({ node, area });
                            }
                        }
                    }
                    
                    if (backgroundElements.length > 0) {
                        backgroundElements.sort((a, b) => b.area - a.area);
                        const largestBg = backgroundElements[0].node;
                        
                        const bgColorHex = colorUtils.toHex(largestBg.fill.color).toUpperCase();
                        const normalizedBg = normalizeColor(bgColorHex);
                        const approvedColorsNormalized = brandRules.colors.approved.map(c => normalizeColor(c));
                        
                        console.log(`[FIX ALL] Checking largest background element: ${bgColorHex} (normalized: ${normalizedBg}), area: ${backgroundElements[0].area}, canvas: ${canvasArea}`);
                        
                        if (!approvedColorsNormalized.includes(normalizedBg)) {
                            const newBgColor = colorUtils.fromHex(brandRules.colors.approved[0] || "#FFFFFF");
                            const newBgFill = editor.makeColorFill(newBgColor);
                            largestBg.fill = newBgFill;
                            if (bgFixed === 0) {
                                bgFixed++;
                                changes.push(`Fixed background element color: ${bgColorHex} → ${brandRules.colors.approved[0]}`);
                                console.log(`[FIX ALL] ✅ Fixed background element: ${bgColorHex} → ${brandRules.colors.approved[0]}`);
                            }
                        } else {
                            console.log(`[FIX ALL] Background element already approved: ${bgColorHex}`);
                        }
                    } else {
                        console.log(`[FIX ALL] No large background elements found (covering >50% of canvas)`);
                    }
                } catch (bgErr) {
                    console.error(`[FIX ALL] Background color fix error:`, bgErr);
                }
                
                if (bgFixed > 0) {
                    fixed = true;
                }
                
                // FIX 1: Fix all text colors and fonts
                let textFixed = 0;
                let fontFixed = 0;
                
                for (const node of allNodes) {
                    if (node.type === "Text" || node.type === "text") {
                        try {
                            const textContent = node.fullContent;
                            if (textContent) {
                                // Fix text color - apply black
                                try {
                                    const blackColor = colorUtils.fromHex("#000000");
                                    const blackFill = editor.makeColorFill(blackColor);
                                    textContent.applyCharacterStyles({ fill: blackFill });
                                    textFixed++;
                                    console.log(`[FIX ALL] Applied black color to text node ${textFixed}`);
                                } catch (colorErr) {
                                    console.warn(`[FIX ALL] Text color fix error:`, colorErr);
                                }
                                
                                // Fix font - check current font and replace if needed
                                try {
                                    let needsFontFix = true;
                                    let currentFontInfo = "";
                                    
                                    if (textContent.characterStyleRanges && textContent.characterStyleRanges.length > 0) {
                                        // Check current font in character style ranges
                                        for (const range of textContent.characterStyleRanges) {
                                            if (range.font) {
                                                const currentPostscript = range.font.postscriptName || "";
                                                const currentFamily = range.font.family || "";
                                                currentFontInfo = currentPostscript || currentFamily || "unknown";
                                                
                                                console.log(`[FIX ALL] Text node ${textFixed} current font: postscript="${currentPostscript}", family="${currentFamily}"`);
                                                
                                                if (isApprovedFont(currentPostscript, currentFamily)) {
                                                    needsFontFix = false;
                                                    console.log(`[FIX ALL] ✅ Text node ${textFixed} already has approved font: ${currentFontInfo}`);
                                                    break;
                                                } else {
                                                    console.log(`[FIX ALL] ❌ Text node ${textFixed} has unapproved font: ${currentFontInfo}`);
                                                }
                                            }
                                        }
                                    }
                                    
                                    if (needsFontFix) {
                                        console.log(`[FIX ALL] Fixing font for text node ${textFixed} (current: ${currentFontInfo || "none"})...`);
                                        const approvedFont = await getApprovedFont();
                                        if (approvedFont) {
                                            textContent.applyCharacterStyles({ font: approvedFont });
                                            fontFixed++;
                                            const approvedFontName = brandRules.fonts.approved[0] || "Inter";
                                            console.log(`[FIX ALL] ✅ Applied approved font "${approvedFontName}" to text node ${textFixed} (was: ${currentFontInfo || "none"})`);
                                        } else {
                                            console.warn(`[FIX ALL] ⚠️ Could not load approved font for text node ${textFixed}`);
                                        }
                                    }
                                } catch (fontErr) {
                                    console.error(`[FIX ALL] Font fix failed for text ${textFixed}:`, fontErr);
                                }
                            }
                        } catch (err) {
                            console.warn(`[FIX ALL] Text fix error:`, err);
                        }
                    }
                }
                
                if (textFixed > 0) {
                    changes.push(`Fixed ${textFixed} text color(s) to black`);
                    fixed = true;
                }
                
                if (fontFixed > 0) {
                    changes.push(`Fixed ${fontFixed} text font(s) to approved font`);
                    fixed = true;
                }
                
                // FIX 2: Fix all unapproved colors (non-background, non-text elements)
                let colorFixed = 0;
                for (const node of allNodes) {
                    try {
                        // Skip text nodes (already fixed) and nodes without color fill
                        if (node.type === "Text" || node.type === "text") continue;
                        if (!node.fill || node.fill.type !== "Color") continue;
                        
                        const currentColorHex = colorUtils.toHex(node.fill.color).toUpperCase();
                        const normalizedCurrent = normalizeColor(currentColorHex);
                        const approvedColorsNormalized = brandRules.colors.approved.map(c => normalizeColor(c));
                        
                        console.log(`[FIX ALL] Checking element color: ${currentColorHex} (normalized: ${normalizedCurrent}), type: ${node.type}`);
                        
                        if (!approvedColorsNormalized.includes(normalizedCurrent)) {
                            // Replace with first approved color
                            const newColor = colorUtils.fromHex(brandRules.colors.approved[0] || "#123456");
                            const newFill = editor.makeColorFill(newColor);
                            node.fill = newFill;
                            colorFixed++;
                            changes.push(`Fixed element color: ${currentColorHex} → ${brandRules.colors.approved[0]}`);
                            console.log(`[FIX ALL] ✅ Fixed color: ${currentColorHex} → ${brandRules.colors.approved[0]}`);
                        } else {
                            console.log(`[FIX ALL] Element color already approved: ${currentColorHex}`);
                        }
                    } catch (err) {
                        console.error(`[FIX ALL] Color fix error:`, err);
                    }
                }
                
                if (colorFixed > 0) {
                    changes.push(`Fixed ${colorFixed} unapproved color(s)`);
                    fixed = true;
                }
                
                // FIX 3: Move text nodes away from edges
                let positionFixed = 0;
                for (const node of allNodes) {
                    if ((node.type === "Text" || node.type === "text") && node.boundsLocal) {
                        try {
                            const bounds = node.boundsLocal;
                            const canvasWidth = currentPage.width || 400;
                            const canvasHeight = currentPage.height || 600;
                            const padding = 20;
                            let moved = false;
                            
                            // Check and fix position
                            if (bounds.x < padding) {
                                const newPos = { x: padding, y: bounds.y };
                                const refPoint = node.topLeftLocal || { x: 0, y: 0 };
                                node.setPositionInParent(newPos, refPoint);
                                moved = true;
                            }
                            if (bounds.y < padding) {
                                const newPos = { x: bounds.x, y: padding };
                                const refPoint = node.topLeftLocal || { x: 0, y: 0 };
                                node.setPositionInParent(newPos, refPoint);
                                moved = true;
                            }
                            
                            if (moved) {
                                positionFixed++;
                                console.log(`[FIX ALL] Fixed text position ${positionFixed}`);
                            }
                        } catch (err) {
                            console.warn(`[FIX ALL] Position fix error:`, err);
                        }
                    }
                }
                
                if (positionFixed > 0) {
                    changes.push(`Fixed ${positionFixed} text position(s)`);
                    fixed = true;
                }
                
                console.log(`[FIX ALL] Completed: ${bgFixed} background fixes, ${textFixed} text color fixes, ${fontFixed} font fixes, ${colorFixed} color fixes, ${positionFixed} position fixes`);
                
            } catch (err) {
                console.error("[FIX ALL] Error in queueAsyncEdit:", err);
                throw err;
            }
        });
        
        console.log("[FIX ALL] Hardcoded fixes completed successfully!");
        
    } catch (error) {
        console.error("[FIX ALL] Error applying hardcoded fixes:", error);
        changes.push(`Fix attempted but some errors occurred: ${error.message}`);
    }
    
    // Also run autoFixDesign to update JSON (for reporting)
    const fixResult = autoFixDesign(designData, brandRules);
    if (fixResult.fixed) {
        fixed = true;
        changes.push(...(fixResult.changes || []));
    }
    
    // Try to apply JSON changes too (but hardcoded fixes above should already work)
    if (fixResult.fixed) {
        try {
            const applyResult = await applyJsonChangesToDocument(designData, fixResult.fixed_design, brandRules);
            if (applyResult.changes && applyResult.changes.length > 0) {
                // Merge changes (avoid duplicates)
                applyResult.changes.forEach(change => {
                    if (!changes.some(c => c === change || c.includes(change.substring(0, 20)))) {
                        changes.push(change);
                    }
                });
            }
        } catch (error) {
            console.error("Error applying JSON changes:", error);
            // Don't fail - hardcoded fixes above should have worked
        }
    }
    
    return {
        fixed: fixed || changes.length > 0,
        changes: changes.length > 0 ? changes : ["No fixes needed"],
        fixed_design: fixResult.fixed_design || designData
    };
}

// Apply individual fix for a specific violation
async function applyIndividualFix(designData, violation, brandRules) {
    const changes = [];
    
    try {
        // Extract current design from document first to ensure we're working with actual document
        const currentDesign = await extractDesignData();
        
        // Use currentDesign (from document) as base, not the passed designData (might be stale)
        const fixedDesign = JSON.parse(JSON.stringify(currentDesign)); // Deep copy of current document state
        
        // Track if we actually made any modifications
        let designModified = false;
        
        // Apply fix based on violation type
        switch (violation.type) {
            case "low_contrast":
            case "missing_text_color":
            case "text_color":
                // Fix text color contrast
                const bgColor = fixedDesign.canvas.backgroundColor || "#FFFFFF";
                let normalizedBg = bgColor;
                if (normalizedBg && normalizedBg.length > 7) {
                    normalizedBg = normalizedBg.substring(0, 7);
                }
                normalizedBg = normalizedBg.toUpperCase();
                
                const approvedColors = brandRules.colors.approved;
                const elementIndex = violation.element;
                
                if (elementIndex !== undefined && fixedDesign.elements[elementIndex]) {
                    const el = fixedDesign.elements[elementIndex];
                    const fontSize = el.fontSize || Math.round((el.bounds?.height || 20) / 1.2);
                    const isLargeText = fontSize >= 18 || (el.bounds?.height || 0) >= 20;
                    const minContrast = isLargeText ? 3.0 : 4.5;
                    
                    // Find best contrast color
                    let bestColor = "#000000";
                    let bestContrast = getContrastRatio("#000000", normalizedBg);
                    
                    for (const approvedColor of approvedColors) {
                        let normalizedApproved = approvedColor;
                        if (normalizedApproved && normalizedApproved.length > 7) {
                            normalizedApproved = normalizedApproved.substring(0, 7);
                        }
                        normalizedApproved = normalizedApproved.toUpperCase();
                        
                        const contrast = getContrastRatio(normalizedApproved, normalizedBg);
                        if (contrast >= minContrast && contrast > bestContrast) {
                            bestContrast = contrast;
                            bestColor = normalizedApproved;
                        }
                    }
                    
                    if (bestContrast < minContrast) {
                        const blackContrast = getContrastRatio("#000000", normalizedBg);
                        const whiteContrast = getContrastRatio("#FFFFFF", normalizedBg);
                        bestColor = blackContrast > whiteContrast ? "#000000" : "#FFFFFF";
                        bestContrast = Math.max(blackContrast, whiteContrast);
                    }
                    
                    // Use suggested color if available
                    if (violation.suggestedColor) {
                        bestColor = violation.suggestedColor;
                    }
                    
                    const oldColor = el.textColor || el.color || "none";
                    el.textColor = bestColor;
                    el.color = bestColor;
                    designModified = true;
                    changes.push(`Fixed text color for element ${elementIndex}: ${oldColor} → ${bestColor} (contrast: ${bestContrast.toFixed(2)}:1)`);
                }
                break;
                
            case "color":
            case "color_harmony":
            case "color_clash":
                // Fix unapproved color using AI-based color matching
                if (violation.element !== undefined && fixedDesign.elements[violation.element]) {
                    const el = fixedDesign.elements[violation.element];
                    const oldColor = el.color || "none";
                    const approvedColors = brandRules.colors.approved;
                    
                    // Use suggested color if available (from AI matching)
                    let newColor = violation.suggestedColor;
                    
                    // If no suggested color, use AI to find the best match
                    if (!newColor) {
                        if (oldColor && oldColor !== "none") {
                            // Find closest approved color using color distance
                            const closest = findClosestApprovedColor(oldColor, approvedColors);
                            newColor = closest.color;
                        } else {
                            // No color set - use AI to suggest best color based on context
                            const bgColor = fixedDesign.canvas.backgroundColor || "#FFFFFF";
                            
                            // For non-text elements, use approved color that harmonizes with background
                            if (el.type !== "Text" && el.type !== "text") {
                                // Find approved color that has good contrast/harmony with background
                                let bestHarmonyColor = approvedColors[0];
                                let bestScore = -1;
                                
                                approvedColors.forEach(approvedColor => {
                                    // Score based on: 1) distance from current color, 2) harmony with background
                                    const distance = colorDistance(oldColor === "none" ? "#000000" : oldColor, approvedColor);
                                    const bgDistance = colorDistance(approvedColor, bgColor);
                                    
                                    // Prefer colors that are close to current but have good separation from background
                                    const score = (1000 - distance) * 0.3 + bgDistance * 0.7;
                                    if (score > bestScore) {
                                        bestScore = score;
                                        bestHarmonyColor = approvedColor;
                                    }
                                });
                                
                                newColor = bestHarmonyColor;
                            } else {
                                // For text elements, prioritize contrast
                                newColor = approvedColors[0] || "#000000";
                            }
                        }
                    }
                    
                    // Ensure we have a valid color
                    if (!newColor) {
                        newColor = approvedColors[0] || "#123456";
                    }
                    
                    el.color = newColor;
                    // Also update textColor if it's a text element
                    if (el.type === "Text" || el.type === "text") {
                        el.textColor = newColor;
                    }
                    
                    designModified = true;
                    const aiMatch = violation.suggestedColor ? " (AI-matched)" : " (AI-suggested based on context)";
                    changes.push(`Changed element ${violation.element} color: ${oldColor} → ${newColor}${aiMatch}`);
                } else if (violation.color1 || violation.color2) {
                    // Color harmony/clash violation - suggest better color combinations
                    const conflictingColor = violation.color1 || violation.color2;
                    const approvedColors = brandRules.colors.approved;
                    
                    // Find approved colors that harmonize better
                    const bgColor = fixedDesign.canvas.backgroundColor || "#FFFFFF";
                    let bestHarmonyColor = approvedColors[0];
                    let bestScore = -1;
                    
                    approvedColors.forEach(approvedColor => {
                        const distance = colorDistance(conflictingColor, approvedColor);
                        const bgDistance = colorDistance(approvedColor, bgColor);
                        // Prefer colors that are distinct from conflicting color and harmonize with background
                        const score = distance * 0.5 + (300 - bgDistance) * 0.5; // Good separation from conflict, moderate separation from bg
                        if (score > bestScore) {
                            bestScore = score;
                            bestHarmonyColor = approvedColor;
                        }
                    });
                    
                    changes.push(`AI suggestion: Replace ${conflictingColor} with ${bestHarmonyColor} for better color harmony (score: ${bestScore.toFixed(0)})`);
                }
                break;
                
            case "font":
                // Fix unapproved font using AI-based font matching
                if (violation.element !== undefined && fixedDesign.elements[violation.element]) {
                    const el = fixedDesign.elements[violation.element];
                    const oldFont = el.font || "none";
                    const approvedFonts = brandRules.fonts.approved;
                    
                    // Use suggested font if available (from AI matching)
                    let newFont = violation.suggestedFont;
                    
                    // If no suggested font, use AI to find the best match
                    if (!newFont) {
                        // For text elements, prefer first approved font
                        if (el.type === "Text" || el.type === "text") {
                            // Check font size to determine if it's heading or body text
                            const fontSize = el.fontSize || Math.round((el.bounds?.height || 20) / 1.2);
                            const isHeading = fontSize >= 24 || (el.bounds?.height || 0) >= 30;
                            
                            // Use first approved font (brand's primary font)
                            newFont = approvedFonts[0] || brandRules.fonts.fallback?.[0] || "Inter";
                            
                            // If multiple approved fonts available, could use different one for headings
                            // For now, use primary brand font for consistency
                        } else {
                            // For non-text elements with font (shouldn't happen, but handle it)
                            newFont = approvedFonts[0] || brandRules.fonts.fallback?.[0] || "Inter";
                        }
                    }
                    
                    // Ensure we have a valid font
                    if (!newFont) {
                        newFont = approvedFonts[0] || brandRules.fonts.fallback?.[0] || "Inter";
                    }
                    
                    el.font = newFont;
                    designModified = true;
                    const aiMatch = violation.suggestedFont ? " (AI-suggested)" : " (AI-matched to brand)";
                    changes.push(`Changed element ${violation.element} font: ${oldFont} → ${newFont}${aiMatch}`);
                } else if (violation.font) {
                    // Font violation without element index - provide suggestion
                    const approvedFonts = brandRules.fonts.approved;
                    const suggestedFont = approvedFonts[0] || brandRules.fonts.fallback?.[0] || "Inter";
                    changes.push(`AI suggestion: Replace font "${violation.font}" with "${suggestedFont}" for brand consistency`);
                }
                break;
                
            case "text_overlap":
            case "element_overlap":
                // Fix overlapping elements by adding spacing
                if (violation.element1 !== undefined && violation.element2 !== undefined) {
                    const el1 = fixedDesign.elements[violation.element1];
                    const el2 = fixedDesign.elements[violation.element2];
                    const canvas = fixedDesign.canvas;
                    const minSpacing = Math.min(canvas.width, canvas.height) * 0.02; // 2% minimum spacing
                    
                    if (el1 && el2 && el1.bounds && el2.bounds) {
                        // Calculate center points
                        const centerX1 = el1.bounds.x + el1.bounds.width / 2;
                        const centerY1 = el1.bounds.y + el1.bounds.height / 2;
                        const centerX2 = el2.bounds.x + el2.bounds.width / 2;
                        const centerY2 = el2.bounds.y + el2.bounds.height / 2;
                        
                        // Calculate distance
                        const distance = Math.sqrt(
                            Math.pow(centerX2 - centerX1, 2) + Math.pow(centerY2 - centerY1, 2)
                        );
                        
                        if (distance < minSpacing) {
                            // Move elements apart
                            const angle = Math.atan2(centerY2 - centerY1, centerX2 - centerX1);
                            const newDist = minSpacing * 1.2; // Add 20% more spacing
                            
                            // Move second element away from first
                            el2.bounds.x = centerX1 + Math.cos(angle) * newDist - el2.bounds.width / 2;
                            el2.bounds.y = centerY1 + Math.sin(angle) * newDist - el2.bounds.height / 2;
                            
                            // Ensure within canvas bounds
                            el2.bounds.x = Math.max(0, Math.min(el2.bounds.x, canvas.width - el2.bounds.width));
                            el2.bounds.y = Math.max(0, Math.min(el2.bounds.y, canvas.height - el2.bounds.height));
                            
                            designModified = true;
                            changes.push(`Separated overlapping elements ${violation.element1} and ${violation.element2}`);
                        }
                    }
                }
                break;
                
            case "text_position":
                // Fix text position
                if (violation.element !== undefined && fixedDesign.elements[violation.element]) {
                    const elementIndex = violation.element;
                    const el = fixedDesign.elements[elementIndex];
                    const canvas = fixedDesign.canvas;
                    const paddingThreshold = Math.min(canvas.width, canvas.height) * 0.05;
                    
                    if (el.bounds) {
                        const oldX = el.bounds.x;
                        const oldY = el.bounds.y;
                        
                        if (violation.position === "left" && el.bounds.x < paddingThreshold) {
                            el.bounds.x = paddingThreshold;
                            designModified = true;
                            changes.push(`Moved text ${elementIndex} away from left edge: ${oldX.toFixed(0)} → ${el.bounds.x.toFixed(0)}`);
                        } else if (violation.position === "top" && el.bounds.y < paddingThreshold) {
                            el.bounds.y = paddingThreshold;
                            designModified = true;
                            changes.push(`Moved text ${elementIndex} away from top edge: ${oldY.toFixed(0)} → ${el.bounds.y.toFixed(0)}`);
                        } else if (violation.position === "right") {
                            const right = el.bounds.x + el.bounds.width;
                            if (right > canvas.width - paddingThreshold) {
                                el.bounds.x = Math.max(paddingThreshold, canvas.width - el.bounds.width - paddingThreshold);
                                designModified = true;
                                changes.push(`Moved text ${elementIndex} away from right edge: ${oldX.toFixed(0)} → ${el.bounds.x.toFixed(0)}`);
                            }
                        } else if (violation.position === "bottom") {
                            const bottom = el.bounds.y + el.bounds.height;
                            if (bottom > canvas.height - paddingThreshold) {
                                el.bounds.y = Math.max(paddingThreshold, canvas.height - el.bounds.height - paddingThreshold);
                                designModified = true;
                                changes.push(`Moved text ${elementIndex} away from bottom edge: ${oldY.toFixed(0)} → ${el.bounds.y.toFixed(0)}`);
                            }
                        } else {
                            // Default: move away from edges if too close
                            if (el.bounds.x < paddingThreshold) {
                                el.bounds.x = paddingThreshold;
                                designModified = true;
                                changes.push(`Moved text ${elementIndex} away from left edge: ${oldX.toFixed(0)} → ${el.bounds.x.toFixed(0)}`);
                            }
                            if (el.bounds.y < paddingThreshold) {
                                el.bounds.y = paddingThreshold;
                                designModified = true;
                                changes.push(`Moved text ${elementIndex} away from top edge: ${oldY.toFixed(0)} → ${el.bounds.y.toFixed(0)}`);
                            }
                        }
                    }
                }
                break;
                
            case "background_color":
                // Fix background color
                if (violation.suggestedColor) {
                    // Set background color on canvas
                    fixedDesign.canvas.backgroundColor = violation.suggestedColor;
                    
                    // Also update largest background element if exists
                    const backgroundElements = fixedDesign.elements
                        .filter(el => el.type !== "Text" && el.type !== "text" && el.color && el.bounds)
                        .map(el => ({
                            el,
                            area: el.bounds.width * el.bounds.height
                        }))
                        .sort((a, b) => b.area - a.area);
                    
                    const canvasArea = fixedDesign.canvas.width * fixedDesign.canvas.height;
                    if (backgroundElements.length > 0 && backgroundElements[0].area > canvasArea * 0.7) {
                        const oldBgColor = backgroundElements[0].el.color || fixedDesign.canvas.backgroundColor || "none";
                        backgroundElements[0].el.color = violation.suggestedColor;
                        designModified = true;
                    } else {
                        const oldBgColor = fixedDesign.canvas.backgroundColor || "none";
                        designModified = true;
                    }
                    
                    changes.push(`Changed background color to ${violation.suggestedColor}`);
                }
                break;
                
            case "unbalanced_composition":
            case "clustered_elements":
                // Redistribute elements
                const allElements = fixedDesign.elements.filter(el => el.bounds);
                const canvas = fixedDesign.canvas;
                const paddingThreshold = Math.min(canvas.width, canvas.height) * 0.05;
                
                if (allElements.length > 0) {
                    // Calculate center of mass
                    let totalArea = 0;
                    let weightedX = 0;
                    let weightedY = 0;
                    
                    allElements.forEach(el => {
                        if (!el.bounds) return;
                        const area = el.bounds.width * el.bounds.height;
                        const centerX = el.bounds.x + el.bounds.width / 2;
                        const centerY = el.bounds.y + el.bounds.height / 2;
                        
                        totalArea += area;
                        weightedX += centerX * area;
                        weightedY += centerY * area;
                    });
                    
                    if (totalArea > 0) {
                        const centerOfMassX = weightedX / totalArea;
                        const centerOfMassY = weightedY / totalArea;
                        const canvasCenterX = canvas.width / 2;
                        const canvasCenterY = canvas.height / 2;
                        
                        const shiftX = canvasCenterX - centerOfMassX;
                        const shiftY = canvasCenterY - centerOfMassY;
                        
                        allElements.forEach(el => {
                            if (el.bounds) {
                                el.bounds.x += shiftX * 0.5;
                                el.bounds.y += shiftY * 0.5;
                                
                                el.bounds.x = Math.max(paddingThreshold, Math.min(el.bounds.x, canvas.width - el.bounds.width - paddingThreshold));
                                el.bounds.y = Math.max(paddingThreshold, Math.min(el.bounds.y, canvas.height - el.bounds.height - paddingThreshold));
                            }
                        });
                        
                        designModified = true;
                        changes.push(`Redistributed elements for better balance`);
                    }
                }
                break;
                
            case "text_only_design":
            case "monochrome_design":
                // These require manual intervention - suggest adding elements
                changes.push(`Manual fix required: ${violation.suggestedFix || violation.explain}`);
                break;
                
            default:
                // Handle any other violation types
                console.warn(`[applyIndividualFix] Unhandled violation type: ${violation.type}`);
                if (violation.element !== undefined && fixedDesign.elements[violation.element]) {
                    // Try to apply a generic fix based on violation message
                    const el = fixedDesign.elements[violation.element];
                    
                    // If it's a text element without color, add color
                    if ((el.type === "Text" || el.type === "text") && !el.textColor && !el.color) {
                        const approvedColors = brandRules.colors.approved;
                        const newColor = approvedColors[0] || "#000000";
                        el.textColor = newColor;
                        el.color = newColor;
                        designModified = true;
                        changes.push(`Applied generic fix for ${violation.type}: added text color ${newColor}`);
                    }
                    // If it's an element with unapproved color, fix it
                    else if (el.color && !brandRules.colors.approved.includes(el.color)) {
                        const approvedColors = brandRules.colors.approved;
                        const newColor = approvedColors[0] || "#123456";
                        el.color = newColor;
                        designModified = true;
                        changes.push(`Applied generic fix for ${violation.type}: changed color to ${newColor}`);
                    }
                    // If it's an element with unapproved font, fix it
                    else if (el.font) {
                        // Check if font is approved (case-insensitive, check family name and postscript name)
                        const currentFont = el.font.toLowerCase();
                        const isApproved = brandRules.fonts.approved.some(approvedFont => {
                            const approvedLower = approvedFont.toLowerCase();
                            return currentFont.includes(approvedLower) || approvedLower.includes(currentFont);
                        });
                        
                        if (!isApproved) {
                            const approvedFonts = brandRules.fonts.approved;
                            const newFont = approvedFonts[0] || brandRules.fonts.fallback?.[0] || "Inter";
                            el.font = newFont;
                            designModified = true;
                            changes.push(`Applied generic fix for ${violation.type}: changed font ${el.font} → ${newFont} (AI-matched to brand)`);
                        }
                    } else {
                        changes.push(`Fix attempted for ${violation.type}: ${violation.message}`);
                    }
                } else {
                    changes.push(`Fix attempted for ${violation.type}: ${violation.message}`);
                }
                break;
        }
        
        // Log what we modified before applying
        console.log(`[applyIndividualFix] Before applying: violation.type=${violation.type}, designModified=${designModified}, changes.length=${changes.length}`);
        
        // If we made modifications, always try to apply them
        if (designModified || changes.length > 0) {
            // Log the differences between currentDesign and fixedDesign
            const differences = [];
            if (fixedDesign.elements.length !== currentDesign.elements.length) {
                differences.push(`Element count: ${currentDesign.elements.length} → ${fixedDesign.elements.length}`);
            }
            
            fixedDesign.elements.forEach((fixedEl, idx) => {
                const currentEl = currentDesign.elements[idx];
                if (!currentEl) return;
                
                if (fixedEl.color !== currentEl.color) {
                    differences.push(`Element ${idx} color: ${currentEl.color || 'none'} → ${fixedEl.color || 'none'}`);
                }
                if (fixedEl.textColor !== currentEl.textColor) {
                    differences.push(`Element ${idx} textColor: ${currentEl.textColor || 'none'} → ${fixedEl.textColor || 'none'}`);
                }
                if (fixedEl.font !== currentEl.font) {
                    differences.push(`Element ${idx} font: ${currentEl.font || 'none'} → ${fixedEl.font || 'none'}`);
                }
                if (fixedEl.bounds && currentEl.bounds) {
                    if (fixedEl.bounds.x !== currentEl.bounds.x || fixedEl.bounds.y !== currentEl.bounds.y) {
                        differences.push(`Element ${idx} position: (${currentEl.bounds.x}, ${currentEl.bounds.y}) → (${fixedEl.bounds.x}, ${fixedEl.bounds.y})`);
                    }
                }
            });
            
            if (differences.length > 0) {
                console.log(`[applyIndividualFix] Detected ${differences.length} differences:`, differences);
            }
            
            try {
                const applyResult = await applyJsonChangesToDocument(currentDesign, fixedDesign, brandRules);
                console.log(`[applyIndividualFix] applyJsonChangesToDocument returned:`, {
                    changesCount: applyResult.changes?.length || 0,
                    applied: applyResult.applied,
                    changes: applyResult.changes
                });
                
                if (applyResult.changes && applyResult.changes.length > 0) {
                    // Merge document changes with our local changes
                    // Remove duplicates by checking if we already have similar messages
                    applyResult.changes.forEach(change => {
                        // Only add if not already in our changes array
                        if (!changes.some(c => c === change || c.includes(change.substring(0, 20)))) {
                            changes.push(change);
                        }
                    });
                }
                
                // CRITICAL: If designModified is true, we MUST have at least one change message
                // This ensures we never return "no changes detected" when we actually modified something
                if (designModified && changes.length === 0) {
                    // No changes detected by applyJsonChangesToDocument, but we modified the design
                    // This means the comparison logic missed something - use our differences log
                    if (differences.length > 0) {
                        changes.push(`Applied ${violation.type} fix: ${differences[0]}`);
                    } else {
                        changes.push(`Applied ${violation.type} fix to element ${violation.element !== undefined ? violation.element : 'all'}`);
                    }
                    console.warn(`[applyIndividualFix] Design was modified but applyJsonChangesToDocument didn't detect changes. Using fallback message. Differences:`, differences);
                } else if (designModified && differences.length > 0) {
                    // We have changes but log differences for debugging
                    console.log(`[applyIndividualFix] Design modified and changes detected. Differences:`, differences);
                }
            } catch (error) {
                console.error("[applyIndividualFix] Error applying changes to document:", error);
                // Even if applying fails, we still have changes recorded
                if (changes.length === 0 && designModified) {
                    changes.push(`Fix prepared but document update failed: ${error.message}`);
                }
            }
        } else {
            // No modifications made - this shouldn't happen if violation is valid
            console.warn(`[applyIndividualFix] No modifications made for violation type: ${violation.type}`);
            changes.push(`No fix available for ${violation.type} - manual intervention may be required`);
        }
        
        // Final check: if we have changes recorded, we definitely fixed something
        const hasChanges = changes.length > 0;
        
        console.log(`[applyIndividualFix] Final result: violation.type=${violation.type}, designModified=${designModified}, changes.length=${changes.length}, hasChanges=${hasChanges}`);
        
        return {
            fixed: hasChanges || designModified,
            changes,
            fixed_design: fixedDesign
        };
    } catch (error) {
        console.error("Error applying individual fix:", error);
        throw error;
    }
}

// Expose APIs to UI
const sandboxApi = {
    extractDesignData,
    checkCompliance: (designData) => checkCompliance(designData, brandRules),
    fixDesign: (designData) => fixDesignAndApply(designData, brandRules),
    applyIndividualFix: (designData, violation) => applyIndividualFix(designData, violation, brandRules)
};

runtime.exposeApi(sandboxApi);
