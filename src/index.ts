#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { launchBrowser, launchBrowserSchema, closeBrowser, closeBrowserSchema, screenshot, screenshotSchema, getPageContent, getPageContentSchema, navigate, navigateSchema, click, clickSchema } from './tools/utility.js';
import { login, loginSchema, checkLoginStatus, checkLoginStatusSchema } from './tools/auth.js';
import { listCourses, listCoursesSchema, selectCourse, selectCourseSchema, listTracks, listTracksSchema, selectTrack, selectTrackSchema, listPastClasses, listPastClassesSchema, viewClassDetails, viewClassDetailsSchema } from './tools/navigation.js';
import { extractTranscript, extractTranscriptSchema, extractResources, extractResourcesSchema, downloadResource, downloadResourceSchema, saveTranscript, saveTranscriptSchema } from './tools/extraction.js';
import { scrapeAllPastClasses, scrapeAllPastClassesSchema } from './tools/bulk.js';

const server = new McpServer({
  name: 'upgrad-lxp',
  version: '1.0.0',
}, {
  capabilities: {
    tools: {},
  },
});

// --- Browser lifecycle ---

server.tool('launch_browser', 'Launch a Firefox browser instance with Playwright', launchBrowserSchema.shape, launchBrowser);

server.tool('close_browser', 'Close the browser instance and clean up resources', closeBrowserSchema.shape, closeBrowser);

// --- Auth ---

server.tool('login', 'Log into UpGrad LXP with email and password', loginSchema.shape, login);

server.tool('check_login_status', 'Check if the user is currently logged in', checkLoginStatusSchema.shape, checkLoginStatus);

// --- Navigation ---

server.tool('list_courses', 'Get a list of available courses from the dashboard', listCoursesSchema.shape, listCourses);

server.tool('select_course', 'Navigate into a specific course', selectCourseSchema.shape, selectCourse);

server.tool('list_tracks', 'List available tracks/modules within the current course', listTracksSchema.shape, listTracks);

server.tool('select_track', 'Navigate into a specific track', selectTrackSchema.shape, selectTrack);

server.tool('list_past_classes', 'Navigate to Past Classes tab and list all past classes', listPastClassesSchema.shape, listPastClasses);

server.tool('view_class_details', 'Open the details of a specific past class', viewClassDetailsSchema.shape, viewClassDetails);

// --- Extraction ---

server.tool('extract_transcript', 'Extract the transcript text from the current class detail view', extractTranscriptSchema.shape, extractTranscript);

server.tool('extract_resources', 'Extract resource links/files from the current class detail view', extractResourcesSchema.shape, extractResources);

server.tool('download_resource', 'Download a specific resource file to disk', downloadResourceSchema.shape, downloadResource);

server.tool('save_transcript', 'Save extracted transcript text to a file', saveTranscriptSchema.shape, saveTranscript);

// --- Utility ---

server.tool('screenshot', 'Take a screenshot of the current page', screenshotSchema.shape, screenshot);

server.tool('get_page_content', 'Get the visible text content of the current page or a specific element', getPageContentSchema.shape, getPageContent);

server.tool('navigate', 'Navigate to a specific URL', navigateSchema.shape, navigate);

server.tool('click', 'Click an element on the page', clickSchema.shape, click);

// --- Bulk ---

server.tool('scrape_all_past_classes', 'Bulk scrape all past classes in the current track — extracts transcripts and resources', scrapeAllPastClassesSchema.shape, scrapeAllPastClasses);

// --- Start ---

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('UpGrad LXP MCP server running on stdio');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
