#!/bin/bash
echo "🔍 Checking remove123 Build Status"
echo "=================================="

cd ~/remove123

echo "🔄 Fetching latest runs..."
gh run list --limit 5

echo ""
echo "📊 Latest run details:"
LATEST_RUN=$(gh run list --limit 1 --json databaseId,status,workflowName,createdAt)

if [ -n "$LATEST_RUN" ] && [ "$LATEST_RUN" != "[]" ]; then
    RUN_ID=$(echo $LATEST_RUN | jq -r '.[0].databaseId')
    STATUS=$(echo $LATEST_RUN | jq -r '.[0].status')
    WORKFLOW=$(echo $LATEST_RUN | jq -r '.[0].workflowName')
    
    echo "🆔 Run ID: $RUN_ID"
    echo "📋 Workflow: $WORKFLOW"
    echo "📊 Status: $STATUS"
    
    if [ "$WORKFLOW" = "Build Android APK" ]; then
        echo "✅ This is our APK build!"
        
        if [ "$STATUS" = "completed" ]; then
            echo "🎉 Build completed!"
            echo "📱 APK available for download"
            echo "🔗 https://github.com/darhoul/remove123/actions/runs/$RUN_ID"
        elif [ "$STATUS" = "in_progress" ]; then
            echo "🔄 Build in progress..."
            echo "Run: gh run watch $RUN_ID"
        fi
    else
        echo "⚠️ This is a different workflow ($WORKFLOW)"
    fi
else
    echo "❌ No runs found yet"
    echo "Creating a test commit to trigger build..."
    
    # إنشاء ملف test لتفعيل البناء
    echo "# Test build $(date)" >> test-build.md
    git add test-build.md
    git commit -m "Test build trigger" --allow-empty
    git push
    
    echo "✅ Build triggered. Check again in 30 seconds..."
fi

echo ""
echo "💡 Commands:"
echo "  gh run list                    # List all runs"
echo "  gh run view [ID] --log         # View logs"
echo "  gh run watch [ID]              # Watch live"
echo "  gh run download [ID]           # Download APK"
echo ""
echo "🌐 Open in browser: https://github.com/darhoul/remove123/actions"
