# Next Steps - SENTRA Brand Compliance Add-on

## ✅ Build Complete!

Your add-on has been successfully built! All files are in the `dist/` directory.

## 🚀 Start the Development Server

Run this command in the `sentra-client` directory:

```powershell
npm run start
```

This will:
- Start a local development server
- Host your add-on at `https://localhost:5241/`
- Enable hot-reload during development

**Or** simply double-click `start.bat` in the `sentra-client` folder.

## 📱 Load the Add-on in Adobe Express

1. **Open Adobe Express** in your browser
   - Go to [https://express.adobe.com](https://express.adobe.com)

2. **Enable Add-on Development Mode**
   - Click the **Add-ons** icon in the left rail
   - Enable the **Add-on Development** switch (top right corner)

3. **Connect to Your Local Add-on**
   - Click **Test your local add-on**
   - Check the checkbox in the "Connect to development server" modal
   - Enter the URL: `https://localhost:5241/`
   - Click **Connect**

4. **Open Your Add-on**
   - The **SENTRA Brand Compliance** add-on will appear in your add-ons list
   - Click it to open the panel

## 🎨 Test the Add-on

1. **Create or Open a Document** in Adobe Express
   - Create a new design with text, colors, and shapes

2. **Open the SENTRA Panel**
   - Click the SENTRA Brand Compliance add-on in the left rail

3. **Check Brand Compliance**
   - Click **"Check Design Compliance"** button
   - Review the **Brand Health Score** (0-100)
   - Check the list of **Violations** if any are found

## 📊 Understanding the Results

- **Score ≥ 90**: ✅ Brand Safe
- **Score ≥ 70**: ⚠️ Minor Brand Drift
- **Score < 70**: ❌ High Brand Risk

Each violation includes:
- **Type**: Color, Font, Logo, or Layout issue
- **Message**: What's wrong
- **Explanation**: Why it matters for brand consistency

## ⚙️ Customize Brand Rules

Edit `src/sandbox/code.js` to change brand rules:

- **Approved Colors**: Update the `approved` array in `brandRules.colors`
- **Approved Fonts**: Update the `approved` array in `brandRules.fonts`
- **Logo Rules**: Adjust `min_padding_px` and `allowed_positions`
- **Aspect Ratios**: Update `allowed_aspect_ratios` array

After making changes, run `npm run build` again to rebuild.

## 🔧 Troubleshooting

- **Server not starting?** Make sure port 5241 is not in use
- **Add-on not loading?** Check that the development server is running
- **Build errors?** Run `npm install` to ensure all dependencies are installed

## 📝 Development Workflow

1. Make changes to source files in `src/`
2. Run `npm run build` to rebuild
3. Refresh the add-on in Adobe Express (or use hot-reload with `npm run start`)
4. Test your changes

## ✨ You're All Set!

Your SENTRA Brand Compliance add-on is ready to use. Happy testing!
