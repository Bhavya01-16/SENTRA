# SENTRA Brand Compliance - Adobe Express Add-on

A brand compliance checking add-on for Adobe Express that validates designs against brand guidelines including colors, fonts, logos, and aspect ratios.

## Features

- ✅ **Color Compliance**: Checks if colors used in the design match approved brand colors
- ✅ **Font Compliance**: Validates fonts against approved brand font list
- ✅ **Logo Compliance**: Ensures logo placement and padding meet brand guidelines
- ✅ **Aspect Ratio Check**: Validates document dimensions against allowed aspect ratios
- ✅ **Brand Health Score**: Provides a comprehensive score (0-100) indicating brand compliance
- ✅ **Violation Reporting**: Detailed list of all brand guideline violations with explanations

## Setup

### Prerequisites

- Node.js version 18 or higher
- Adobe Express account with Add-on Development mode enabled

### Installation

1. Install dependencies:
```bash
npm install
```

2. Build the add-on:
```bash
npm run build
```

3. Start the development server:
```bash
npm run start
```

The add-on will be available at `https://localhost:5241/`

## Loading the Add-on in Adobe Express

1. Open Adobe Express in your browser
2. Click the **Add-ons** icon in the left rail
3. Enable the **Add-on Development** switch in the top right corner
4. Click **Test your local add-on**
5. Check the checkbox in the "Connect to development server" modal
6. Enter the URL: `https://localhost:5241/`
7. Click **Connect**
8. The SENTRA Brand Compliance add-on will appear in your add-ons list

## Configuration

Brand rules can be customized in `src/sandbox/code.js` (currently hardcoded) or by loading from `src/brand-rules.json`:

- Approved colors
- Approved fonts
- Logo placement rules
- Allowed aspect ratios

## Usage

1. Open a document in Adobe Express
2. Open the SENTRA Brand Compliance add-on panel
3. Click **Check Design Compliance**
4. Review the brand health score and violations
5. Address any violations to improve your brand compliance score

## Project Structure

```
sentra-client/
├── src/
│   ├── index.html          # Main UI HTML
│   ├── manifest.json       # Add-on manifest
│   ├── brand-rules.json    # Brand compliance rules (reference)
│   ├── ui/
│   │   ├── index.js        # UI entry point
│   │   └── components/
│   │       ├── App.js      # Main UI component
│   │       └── App.css.js  # Component styles
│   └── sandbox/
│       └── code.js         # Document sandbox code (brand checking logic)
├── package.json            # Dependencies and scripts
├── webpack.config.js       # Webpack configuration
└── dist/                   # Built files (generated)
```

## Development

- **Build**: `npm run build` - Creates production build in `dist/`
- **Start**: `npm run start` - Starts development server with hot reload
- **Clean**: `npm run clean` - Cleans the dist directory
- **Package**: `npm run package` - Creates a package for distribution

## Technologies Used

- Adobe Express Add-on SDK
- Express Document SDK
- Spectrum Web Components
- Lit (Web Components)
- Webpack
- Babel

## License

MIT License
