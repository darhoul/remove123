#!/bin/bash
echo "📱 Setting up Android build for remove123..."

cd ~/remove123

echo "1. Install Capacitor and build Android"
echo "2. Simple WebView Android (quick)"
echo "3. View current files"
echo "4. Run GitHub Actions workflow"
echo "0. Exit"

read -p "Select: " choice

case $choice in
    1)
        echo "Installing Capacitor..."
        npm install @capacitor/core @capacitor/cli @capacitor/android
        npm run build
        npx cap init remove123 com.remove123.app --web-dir=dist
        npx cap add android
        npx cap copy android
        echo "✅ Capacitor setup complete"
        ;;
    2)
        echo "Setting up WebView Android..."
        mkdir -p .github/workflows
        cat > .github/workflows/android.yml << 'WORKFLOW'
name: Android Build
on: [push]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - run: npm ci && npm run build
      - run: |
          mkdir -p android/app/src/main/assets
          cp -r dist/* android/app/src/main/assets/
          echo "Created Android WebView project"
      - uses: actions/upload-artifact@v4
        with:
          name: web-app
          path: dist/
WORKFLOW
        echo "✅ WebView workflow created"
        ;;
    3)
        echo "📁 Current files:"
        ls -la
        echo ""
        echo "📄 package.json content:"
        cat package.json | head -20
        ;;
    4)
        echo "🚀 Triggering build..."
        git add .
        git commit -m "Trigger Android build" --allow-empty
        git push
        echo "✅ Build triggered. Check: https://github.com/darhoul/remove123/actions"
        ;;
    0)
        exit 0
        ;;
esac
