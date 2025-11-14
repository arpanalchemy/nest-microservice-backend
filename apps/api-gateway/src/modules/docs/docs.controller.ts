import { Controller, Get, Param, Res, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { join } from 'path';
import { existsSync } from 'fs';
import { DocsService } from './docs.service';
import { Public } from '../../decorators/public.decorator';

@Controller('docs')
@Public()
export class DocsController {
  constructor(private readonly docsService: DocsService) {}

  @Get()
  async getDocsIndex(@Res() res: Response) {
    try {
      const docs = this.docsService.getDocsList();

      const html = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>NestJS Microservice Boilerplate - Documentation Hub</title>
          <link rel="preconnect" href="https://cdnjs.cloudflare.com">
          <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
          <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet" crossorigin="anonymous">
          <style>
            :root {
              --primary-color: #0d1117;
              --secondary-color: #161b22;
              --accent-color: #1f6feb;
              --success-color: #3fb950;
              --warning-color: #d29922;
              --danger-color: #f85149;
              --text-light: #f0f6fc;
              --text-muted: #8b949e;
              --border-color: #30363d;
              --card-bg: #161b22;
              --gradient-primary: linear-gradient(135deg, #0d1117 0%, #161b22 50%, #1c2128 100%);
              --gradient-accent: linear-gradient(135deg, #1f6feb 0%, #58a6ff 100%);
              --gradient-success: linear-gradient(135deg, #238636 0%, #3fb950 100%);
            }

            * {
              margin: 0; 
              padding: 0;
              box-sizing: border-box;
            }

            body {
              font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              background: var(--primary-color);
              color: var(--text-light);
              line-height: 1.6;
              overflow-x: hidden;
            }

            .container-fluid {
              padding: 0;
            }

            /* Header Styles */
            .header { 
              background: var(--gradient-primary);
              padding: 3rem 0 2.5rem;
              position: relative;
              overflow: hidden;
              border-bottom: 1px solid var(--border-color);
            }

            .header::before {
              content: '';
              position: absolute;
              top: 0;
              left: 0;
              right: 0;
              bottom: 0;
              background: 
                radial-gradient(circle at 20% 50%, rgba(31, 111, 235, 0.1) 0%, transparent 50%),
                radial-gradient(circle at 80% 80%, rgba(63, 185, 80, 0.1) 0%, transparent 50%);
              opacity: 1;
            }

            .header-content {
              position: relative;
              z-index: 2;
            }

            .logo {
              font-size: 2.8rem;
              font-weight: 800;
              color: var(--text-light);
              margin-bottom: 0.5rem;
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 1rem;
              letter-spacing: -0.5px;
            }

            .logo i {
              color: var(--accent-color);
              font-size: 2.5rem;
            }

            .subtitle {
              color: var(--text-muted);
              font-size: 1.1rem;
              margin-bottom: 2rem;
              font-weight: 400;
            }

            .security-badge {
              display: inline-flex;
              align-items: center;
              background: rgba(31, 111, 235, 0.1);
              border: 1px solid var(--accent-color);
              color: var(--accent-color);
              padding: 0.6rem 1.4rem;
              border-radius: 6px;
              font-size: 0.85rem;
              font-weight: 500;
              margin: 0.4rem;
              transition: all 0.3s ease;
              backdrop-filter: blur(10px);
            }

            .security-badge:hover {
              background: rgba(31, 111, 235, 0.2);
              transform: translateY(-2px);
              box-shadow: 0 4px 12px rgba(31, 111, 235, 0.3);
              border-color: #58a6ff;
            }

            /* Navigation */
            .nav-section {
              background: var(--secondary-color);
              padding: 1.5rem 0;
              border-bottom: 1px solid var(--border-color);
            }

            .nav-link {
              color: var(--text-light);
              text-decoration: none;
              padding: 0.75rem 1.5rem;
              border-radius: 8px;
              transition: all 0.3s ease;
              border: 1px solid transparent;
              display: inline-flex;
              align-items: center;
              gap: 0.5rem;
              margin: 0.25rem;
            }

            .nav-link:hover {
              background: rgba(31, 111, 235, 0.1);
              color: var(--accent-color);
              border-color: var(--border-color);
              transform: translateY(-2px);
            }

            /* Main Content */
            .main-content {
              padding: 3rem 0;
              background: var(--primary-color);
            }

            .section-title {
              font-size: 2.5rem;
              font-weight: 700;
              margin-bottom: 1rem;
              color: var(--text-light);
              text-align: center;
              letter-spacing: -0.5px;
            }

            .section-subtitle {
              text-align: center;
              color: var(--text-muted);
              margin-bottom: 3rem;
              font-size: 1.1rem;
            }

            /* Cards Grid */
            .docs-grid {
              display: grid;
              grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
              gap: 2rem;
              margin: 2rem 0;
            }

            .doc-card {
              background: var(--card-bg);
              border: 1px solid var(--border-color);
              border-radius: 12px;
              padding: 2rem;
              transition: all 0.3s ease;
              position: relative;
              overflow: hidden;
            }

            .doc-card::before {
              content: '';
              position: absolute;
              top: 0;
              left: 0;
              right: 0;
              height: 4px;
              background: var(--gradient-accent);
              transform: scaleX(0);
              transition: transform 0.3s ease;
            }

            .doc-card:hover {
              transform: translateY(-8px);
              box-shadow: 0 20px 40px rgba(31, 111, 235, 0.2);
              border-color: var(--accent-color);
            }

            .doc-card:hover::before {
              transform: scaleX(1);
            }

            .doc-icon {
              font-size: 2.5rem;
              color: var(--accent-color);
              margin-bottom: 1rem;
              display: block;
              text-align: center;
            }

            .doc-icon i {
              font-size: inherit;
              color: inherit;
            }

            .doc-title {
              font-size: 1.3rem;
              font-weight: 600;
              margin-bottom: 1rem;
              color: var(--text-light);
            }

            .doc-description {
              color: var(--text-muted);
              margin-bottom: 1.5rem;
              line-height: 1.6;
            }

            .doc-link {
              display: inline-flex;
              align-items: center;
              gap: 0.5rem;
              color: var(--accent-color);
              text-decoration: none;
              font-weight: 500;
              transition: all 0.3s ease;
            }

            .doc-link:hover {
              color: #58a6ff;
              transform: translateX(5px);
            }

            /* Features Section */
            .features-section {
              background: var(--secondary-color);
              padding: 3rem 0;
              margin: 3rem 0;
            }

            .feature-card {
              text-align: center;
              padding: 2rem;
            }

            .feature-icon {
              font-size: 3rem;
              color: var(--accent-color);
              margin-bottom: 1rem;
            }

            .feature-title {
              font-size: 1.2rem;
              font-weight: 600;
              margin-bottom: 1rem;
              color: var(--text-light);
            }

            .feature-description {
              color: var(--text-muted);
            }

            /* Quick Actions */
            .quick-actions {
              background: var(--card-bg);
              border: 1px solid var(--border-color);
              border-radius: 12px;
              padding: 2rem;
              margin: 2rem 0;
            }

            .action-btn {
              display: inline-flex;
              align-items: center;
              gap: 0.5rem;
              background: var(--gradient-accent);
              color: var(--text-light);
              text-decoration: none;
              padding: 0.75rem 1.5rem;
              border-radius: 6px;
              font-weight: 500;
              transition: all 0.3s ease;
              margin: 0.5rem;
              border: none;
            }

            .action-btn:hover {
              transform: translateY(-2px);
              box-shadow: 0 8px 20px rgba(31, 111, 235, 0.4);
              color: var(--text-light);
              background: linear-gradient(135deg, #58a6ff 0%, #1f6feb 100%);
            }

            .action-btn.secondary {
              background: transparent;
              border: 1px solid var(--border-color);
              color: var(--text-light);
            }

            .action-btn.secondary:hover {
              border-color: var(--accent-color);
              background: rgba(31, 111, 235, 0.1);
              color: #58a6ff;
            }

            /* Responsive Design */
            @media (max-width: 768px) {
              .logo {
                font-size: 2rem;
              }
              
              .docs-grid {
                grid-template-columns: 1fr;
                gap: 1.5rem;
              }
              
              .doc-card {
                padding: 1.5rem;
              }
              
              .nav-link {
                padding: 0.5rem 1rem;
                font-size: 0.9rem;
              }
            }

            /* Animations */
            @keyframes fadeInUp {
              from {
                opacity: 0;
                transform: translateY(30px);
              }
              to {
                opacity: 1;
                transform: translateY(0);
              }
            }

            .fade-in-up {
              animation: fadeInUp 0.6s ease-out;
            }

            /* Scrollbar */
            ::-webkit-scrollbar {
              width: 8px;
            }

            ::-webkit-scrollbar-track {
              background: var(--secondary-color);
            }

            ::-webkit-scrollbar-thumb {
              background: var(--accent-color);
              border-radius: 4px;
            }

            ::-webkit-scrollbar-thumb:hover {
              background: var(--success-color);
            }
          </style>
        </head>
        <body>
          <div class="container-fluid">
            <!-- Header -->
            <div class="header">
              <div class="container">
                <div class="header-content text-center">
                  <div class="logo">
                    <i class="fas fa-code"></i>
                    <span>NestJS Microservice Boilerplate</span>
                  </div>
                  <p class="subtitle">Production-Ready Multi-Tenant Backend Template</p>
                  <div class="security-badges">
                    <span class="security-badge">
                      <i class="fas fa-database me-2"></i>Multi-Tenant
                    </span>
                    <span class="security-badge">
                      <i class="fas fa-network-wired me-2"></i>Microservices
                    </span>
                    <span class="security-badge">
                      <i class="fas fa-shield-alt me-2"></i>Production-Ready
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Navigation -->
            <div class="nav-section">
              <div class="container">
                <div class="text-center">
                  <a href="/docs/healthcheck" class="nav-link">
                    <i class="fas fa-heartbeat"></i>System Health
                  </a>
                  <a href="/api" class="nav-link">
                    <i class="fas fa-code"></i>API Documentation
                  </a>
                  <a href="/docs" class="nav-link">
                    <i class="fas fa-book"></i>Documentation Hub
                  </a>
                  <a href="/docs/01-project-tech-stack" class="nav-link">
                    <i class="fas fa-layer-group"></i>Tech Stack
                  </a>
                </div>
              </div>
            </div>

            <!-- Main Content -->
            <div class="main-content">
              <div class="container">
                <h1 class="section-title">Documentation Hub</h1>
                <p class="section-subtitle">
                  Complete documentation for the NestJS Microservice Boilerplate - 
                  your guide to building scalable, multi-tenant backend applications
                </p>

                <!-- Documentation Grid -->
                <div class="docs-grid">
                ${docs
                  .map(
                    (doc, index) => `
                    <div class="doc-card fade-in-up" style="animation-delay: ${index * 0.1}s">
                      <div class="doc-icon">
                        ${this.getDocIcon(doc.name)}
                  </div>
                      <h3 class="doc-title">${doc.displayName}</h3>
                      <p class="doc-description">
                        ${this.getDocDescription(doc.name)}
                      </p>
                      <a href="/docs/${doc.name}" class="doc-link">
                        View Documentation <i class="fas fa-arrow-right"></i>
                      </a>
                    </div>
                  `,
                  )
                  .join('')}
              </div>

                <!-- Features Section -->
                <div class="features-section">
                  <div class="container">
                    <h2 class="section-title">Platform Features</h2>
                    <div class="row">
                      <div class="col-md-3">
                        <div class="feature-card">
                          <div class="feature-icon">
                            <i class="fas fa-shield-virus"></i>
              </div>
                          <h3 class="feature-title">Authentication</h3>
                          <p class="feature-description">JWT-based auth with AWS Cognito integration and RBAC</p>
            </div>
          </div>
                      <div class="col-md-3">
                        <div class="feature-card">
                          <div class="feature-icon">
                            <i class="fas fa-database"></i>
                          </div>
                          <h3 class="feature-title">Multi-Tenant</h3>
                          <p class="feature-description">Isolated databases with complete tenant separation</p>
                        </div>
                      </div>
                      <div class="col-md-3">
                        <div class="feature-card">
                          <div class="feature-icon">
                            <i class="fas fa-network-wired"></i>
                          </div>
                          <h3 class="feature-title">Microservices</h3>
                          <p class="feature-description">Scalable architecture with gRPC communication</p>
                        </div>
                      </div>
                      <div class="col-md-3">
                        <div class="feature-card">
                          <div class="feature-icon">
                            <i class="fas fa-cloud"></i>
                          </div>
                          <h3 class="feature-title">Infrastructure</h3>
                          <p class="feature-description">Pulumi IaC, Docker, and CI/CD pipeline included</p>
                        </div>
                      </div>
                    </div>
                  </div>
              </div>

                <!-- Quick Actions -->
                <div class="quick-actions">
                  <h3 class="section-title">Quick Actions</h3>
                  <div class="text-center">
                    <a href="/api" class="action-btn">
                      <i class="fas fa-code"></i>API Documentation
                    </a>
                    <a href="/docs/healthcheck" class="action-btn secondary">
                      <i class="fas fa-heartbeat"></i>System Health
                    </a>
                    <a href="/api" class="action-btn secondary">
                      <i class="fas fa-code"></i>Swagger API Docs
                    </a>
                    <a href="/api/health" class="action-btn secondary">
                      <i class="fas fa-heartbeat"></i>Health Check
                    </a>
              </div>
            </div>
          </div>
            </div>
          </div>

          <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
        </body>
        </html>
      `;

      res.send(html);
    } catch (error) {
      res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        message: 'Error loading documentation',
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      });
    }
  }

  private getDocIcon(docName: string): string {
    const iconMap: { [key: string]: string } = {
      'TENANT_MIGRATION_FIX': '<i class="fas fa-database"></i>',
      README: '<i class="fas fa-book"></i>',
    };
    return iconMap[docName] || '<i class="fas fa-file-alt"></i>';
  }

  private getDocDescription(docName: string): string {
    const descMap: { [key: string]: string } = {
      'TENANT_MIGRATION_FIX':
        'Guide for fixing tenant migration issues and database setup.',
      README:
        'Welcome guide and getting started documentation for the NestJS Microservice Boilerplate.',
    };
    return (
      descMap[docName] ||
      'Documentation for the NestJS Microservice Boilerplate.'
    );
  }

  @Get('healthcheck')
  async getHealthCheck(@Res() res: Response) {
    try {
      // Use built-in fetch API to get health data from /api/health
      const healthResponse = await fetch('http://localhost:3000/api/health');
      const healthResponseData = (await healthResponse.json()) as {
        status: string;
        data: {
          status: string;
          timestamp: string;
          uptime: string;
          uptimeMs: number;
          environment: string;
          connections: {
            userService: string;
            database: string;
            redis: string;
          };
        };
      };

      const healthData = healthResponseData.data;

      const html = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>System Health Check - NestJS Microservice Boilerplate</title>
          <link rel="preconnect" href="https://cdnjs.cloudflare.com">
          <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
          <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet" crossorigin="anonymous">
          <style>
            :root {
              --primary-color: #0d1117;
              --secondary-color: #161b22;
              --accent-color: #1f6feb;
              --success-color: #3fb950;
              --warning-color: #d29922;
              --danger-color: #f85149;
              --text-light: #f0f6fc;
              --text-muted: #8b949e;
              --border-color: #30363d;
              --card-bg: #161b22;
              --gradient-primary: linear-gradient(135deg, #0d1117 0%, #161b22 50%, #1c2128 100%);
              --gradient-success: linear-gradient(135deg, #238636 0%, #3fb950 100%);
              --gradient-danger: linear-gradient(135deg, #da3633 0%, #f85149 100%);
            }

            * {
              margin: 0; 
              padding: 0;
              box-sizing: border-box;
            }

            body {
              font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              background: var(--primary-color);
              color: var(--text-light);
              line-height: 1.6;
            }

            .container-fluid {
              padding: 0;
            }

            /* Header */
            .header { 
              background: var(--gradient-primary);
              padding: 2rem 0;
              position: relative;
              overflow: hidden;
            }

            .header::before {
              content: '';
              position: absolute;
              top: 0;
              left: 0;
              right: 0;
              bottom: 0;
              background: 
                radial-gradient(circle at 20% 50%, rgba(31, 111, 235, 0.1) 0%, transparent 50%),
                radial-gradient(circle at 80% 80%, rgba(63, 185, 80, 0.1) 0%, transparent 50%);
              opacity: 1;
            }

            .header-content {
              position: relative;
              z-index: 2;
            }

            .logo {
              font-size: 2.8rem;
              font-weight: 800;
              color: var(--text-light);
              margin-bottom: 0.5rem;
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 1rem;
              letter-spacing: -0.5px;
            }

            .logo i {
              color: var(--accent-color);
              font-size: 2.5rem;
            }

            /* Navigation */
            .nav-section {
              background: var(--secondary-color);
              padding: 1rem 0;
              border-bottom: 1px solid var(--border-color);
            }

            .nav-link {
              color: var(--text-light);
              text-decoration: none;
              padding: 0.5rem 1rem;
              border-radius: 6px;
              transition: all 0.3s ease;
              border: 1px solid transparent;
              display: inline-flex;
              align-items: center;
              gap: 0.5rem;
              margin: 0.25rem;
            }

            .nav-link:hover {
              background: rgba(31, 111, 235, 0.1);
              color: var(--accent-color);
              border-color: var(--border-color);
              transform: translateY(-2px);
            }

            /* Main Content */
            .main-content {
              padding: 3rem 0;
              background: var(--primary-color);
            }

            .section-title {
              font-size: 2.5rem;
              font-weight: 700;
              margin-bottom: 1rem;
              color: var(--text-light);
              text-align: center;
              letter-spacing: -0.5px;
            }

                         /* Status Card */
            .status-card {
               background: var(--card-bg);
               border: 2px solid ${healthData.status === 'ok' ? 'var(--success-color)' : 'var(--danger-color)'};
               border-radius: 16px;
               padding: 2rem;
               margin: 2rem 0;
              text-align: center;
               position: relative;
               overflow: hidden;
             }

             .status-card::before {
               content: '';
               position: absolute;
               top: 0;
               left: 0;
               right: 0;
               height: 4px;
               background: ${healthData.status === 'ok' ? 'var(--gradient-success)' : 'var(--gradient-danger)'};
             }

            .status-indicator {
              display: inline-block;
               width: 16px;
               height: 16px;
              border-radius: 50%;
               background: ${healthData.status === 'ok' ? 'var(--success-color)' : 'var(--danger-color)'};
               margin-right: 12px;
              animation: pulse 2s infinite;
               box-shadow: 0 0 20px ${healthData.status === 'ok' ? 'var(--success-color)' : 'var(--danger-color)'};
            }

            @keyframes pulse {
              0% { 
                opacity: 1; 
                transform: scale(1);
              }
              50% { 
                opacity: 0.7; 
                transform: scale(1.1);
              }
              100% { 
                opacity: 1; 
                transform: scale(1);
              }
            }

            .status-text {
               font-size: 1.5em;
               font-weight: 700;
               color: ${healthData.status === 'ok' ? 'var(--success-color)' : 'var(--danger-color)'};
              text-transform: uppercase;
               letter-spacing: 2px;
             }

            .status-description {
              color: var(--text-muted);
              margin-top: 1rem;
              font-size: 1.1rem;
            }

            /* Metrics Grid */
            .metrics-grid {
              display: grid;
              grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
              gap: 1.5rem;
              margin: 2rem 0;
            }

            .metric-card {
              background: var(--card-bg);
              border: 1px solid var(--border-color);
              border-radius: 12px;
              padding: 1.5rem;
              text-align: center;
              transition: all 0.3s ease;
              position: relative;
              overflow: hidden;
            }

            .metric-card::before {
              content: '';
              position: absolute;
              top: 0;
              left: 0;
              right: 0;
              height: 3px;
              background: var(--gradient-success);
              transform: scaleX(0);
              transition: transform 0.3s ease;
            }

            .metric-card:hover {
              transform: translateY(-4px);
              box-shadow: 0 12px 30px rgba(31, 111, 235, 0.2);
              border-color: var(--accent-color);
            }

            .metric-card:hover::before {
              transform: scaleX(1);
            }

            .metric-icon {
              font-size: 2rem;
              color: var(--accent-color);
              margin-bottom: 1rem;
            }

            .metric-value {
              font-size: 2.5em;
              font-weight: 700;
              color: var(--text-light);
              margin: 0.5rem 0;
              font-family: 'SF Mono', Monaco, 'Cascadia Code', 'Roboto Mono', Consolas, 'Courier New', monospace;
            }

            .metric-label {
              color: var(--text-muted);
              font-size: 0.9rem;
              text-transform: uppercase;
              letter-spacing: 1px;
              font-weight: 500;
            }

            /* Uptime Display */
            .uptime-section {
              background: var(--card-bg);
              border: 1px solid var(--border-color);
              border-radius: 12px;
              padding: 2rem;
              margin: 2rem 0;
              text-align: center;
            }

                         .uptime-display {
               font-family: 'SF Mono', Monaco, 'Cascadia Code', 'Roboto Mono', Consolas, 'Courier New', monospace;
               background: var(--secondary-color);
               padding: 1rem;
               border-radius: 8px;
               margin: 1rem 0;
               font-size: 1.2rem;
               color: var(--accent-color);
               border: 1px solid var(--border-color);
             }

             /* Connection Status */
             .connection-status {
               margin-top: 0.5rem;
               padding: 0.25rem 0.5rem;
               border-radius: 4px;
               font-size: 0.8rem;
               font-weight: 500;
             }

            .connection-status.success {
              background: rgba(63, 185, 80, 0.1);
              color: var(--success-color);
              border: 1px solid var(--success-color);
            }

            .connection-status.error {
              background: rgba(248, 81, 73, 0.1);
              color: var(--danger-color);
              border: 1px solid var(--danger-color);
            }

            /* Quick Actions */
            .quick-actions {
              background: var(--card-bg);
              border: 1px solid var(--border-color);
              border-radius: 12px;
              padding: 2rem;
              margin: 2rem 0;
              text-align: center;
            }

            .action-btn {
              display: inline-flex;
              align-items: center;
              gap: 0.5rem;
              background: var(--gradient-accent);
              color: var(--text-light);
              text-decoration: none;
              padding: 0.75rem 1.5rem;
              border-radius: 6px;
              font-weight: 500;
              transition: all 0.3s ease;
              margin: 0.5rem;
              border: none;
            }

            .action-btn:hover {
              transform: translateY(-2px);
              box-shadow: 0 8px 20px rgba(31, 111, 235, 0.4);
              color: var(--text-light);
              background: linear-gradient(135deg, #58a6ff 0%, #1f6feb 100%);
            }

            .action-btn.secondary {
              background: transparent;
              border: 1px solid var(--border-color);
              color: var(--text-light);
            }

            .action-btn.secondary:hover {
              border-color: var(--accent-color);
              background: rgba(31, 111, 235, 0.1);
              color: #58a6ff;
            }

            /* Responsive */
            @media (max-width: 768px) {
              .logo {
                font-size: 2rem;
              }
              
              .metrics-grid {
                grid-template-columns: 1fr;
                gap: 1rem;
              }
              
              .metric-card {
                padding: 1rem;
              }
            }

            /* Animations */
            @keyframes fadeInUp {
              from {
                opacity: 0;
                transform: translateY(30px);
              }
              to {
                opacity: 1;
                transform: translateY(0);
              }
            }

            .fade-in-up {
              animation: fadeInUp 0.6s ease-out;
            }
          </style>
        </head>
        <body>
          <div class="container-fluid">
            <!-- Header -->
            <div class="header">
              <div class="container">
                <div class="header-content text-center">
                  <div class="logo">
                    <i class="fas fa-code"></i>
                    <span>NestJS Microservice Boilerplate</span>
                  </div>
                  <h1>System Health Monitor</h1>
                  <p class="text-muted">Real-time system status and performance metrics</p>
                </div>
              </div>
            </div>

            <!-- Navigation -->
            <div class="nav-section">
              <div class="container">
                <div class="text-center">
                  <a href="/docs" class="nav-link">
                    <i class="fas fa-home"></i>Back to Docs
                  </a>
                  <a href="/api" class="nav-link">
                    <i class="fas fa-code"></i>API Docs
                  </a>
                  <button onclick="location.reload()" class="nav-link" style="background: none; border: none; cursor: pointer;">
                    <i class="fas fa-sync-alt"></i>Refresh
                  </button>
                </div>
              </div>
            </div>

            <!-- Main Content -->
            <div class="main-content">
              <div class="container">
                                <!-- Status Card -->
                <div class="status-card fade-in-up">
                <span class="status-indicator"></span>
                <span class="status-text">${healthData.status}</span>
                  <p class="status-description">
                    ${healthResponseData.status === 'success' ? 'All systems operational and secure' : 'Issues detected - investigation required'}
                  </p>
              </div>

                <!-- Metrics Grid -->
                <h2 class="section-title">System Metrics</h2>
              <div class="metrics-grid">
                  <div class="metric-card fade-in-up" style="animation-delay: 0.1s">
                    <div class="metric-icon">
                      <i class="fas fa-server"></i>
                    </div>
                    <div class="metric-value">${healthResponse.status}</div>
                  <div class="metric-label">HTTP Status</div>
                </div>
                  <div class="metric-card fade-in-up" style="animation-delay: 0.2s">
                    <div class="metric-icon">
                      <i class="fas fa-globe"></i>
                    </div>
                  <div class="metric-value">${healthData.environment}</div>
                  <div class="metric-label">Environment</div>
                </div>
                  <div class="metric-card fade-in-up" style="animation-delay: 0.3s">
                    <div class="metric-icon">
                      <i class="fas fa-shield-alt"></i>
                    </div>
                    <div class="metric-value">${healthResponseData.status}</div>
                    <div class="metric-label">Overall Status</div>
                  </div>
                  <div class="metric-card fade-in-up" style="animation-delay: 0.4s">
                    <div class="metric-icon">
                      <i class="fas fa-clock"></i>
                    </div>
                    <div class="metric-value">${new Date(healthData.timestamp).toLocaleTimeString()}</div>
                    <div class="metric-label">Last Check</div>
                  </div>
                </div>

                <!-- Connection Status -->
                <div class="connection-section fade-in-up" style="animation-delay: 0.5s">
                  <h2 class="section-title">Service Connections</h2>
                  <div class="metrics-grid">
                <div class="metric-card">
                      <div class="metric-icon">
                        <i class="fas fa-users"></i>
                      </div>
                      <div class="metric-value">${healthData.connections.userService}</div>
                      <div class="metric-label">User Service</div>
                      <div class="connection-status success">
                        <i class="fas fa-check-circle"></i> Connected
                      </div>
                </div>
                <div class="metric-card">
                      <div class="metric-icon">
                        <i class="fas fa-database"></i>
                      </div>
                      <div class="metric-value">${healthData.connections.database}</div>
                      <div class="metric-label">Database</div>
                      <div class="connection-status success">
                        <i class="fas fa-check-circle"></i> Connected
                      </div>
                    </div>
                    <div class="metric-card">
                      <div class="metric-icon">
                        <i class="fas fa-memory"></i>
                      </div>
                      <div class="metric-value">${healthData.connections.redis}</div>
                      <div class="metric-label">Redis Cache</div>
                      <div class="connection-status success">
                        <i class="fas fa-check-circle"></i> Connected
                      </div>
                    </div>
                </div>
              </div>

                <!-- Timestamp Section -->
                <div class="uptime-section fade-in-up" style="animation-delay: 0.6s">
                  <h3 class="section-title">System Information</h3>
              <div class="uptime-display">
                    Uptime: ${healthData.uptime}
                  </div>
                  <p class="text-muted">Environment: ${healthData.environment}</p>
              </div>

                <!-- Quick Actions -->
                <div class="quick-actions fade-in-up" style="animation-delay: 0.7s">
                  <h3 class="section-title">Quick Actions</h3>
                  <div>
                    <a href="/api" class="action-btn">
                      <i class="fas fa-code"></i>API Documentation
                    </a>
                    <a href="/docs" class="action-btn secondary">
                      <i class="fas fa-book"></i>Documentation Hub
                    </a>
                    <button onclick="location.reload()" class="action-btn secondary">
                      <i class="fas fa-sync-alt"></i>Refresh Status
                    </button>
              </div>
            </div>
          </div>
            </div>
          </div>

          <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
        </body>
        </html>
      `;

      res.send(html);
    } catch (error) {
      res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        message: 'Error fetching health check data',
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      });
    }
  }

  @Get(':filename')
  async getDoc(@Param('filename') filename: string, @Res() res: Response) {
    // Prevent reserved/static pages from being handled as markdown docs
    const reserved = ['email-samples', 'healthcheck'];
    if (reserved.includes(filename)) {
      return res.status(HttpStatus.NOT_FOUND).json({
        message: 'Document not found',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }
    try {
      const doc = await this.docsService.getDocContent(filename);

      const html = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>${doc.displayName} - NestJS Microservice Boilerplate</title>
          <link rel="preconnect" href="https://cdnjs.cloudflare.com">
          <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
          <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet" crossorigin="anonymous">
          <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.8.0/styles/github-dark.min.css">
          <style>
            :root {
              --primary-color: #1a1a2e;
              --secondary-color: #16213e;
              --accent-color: #0f3460;
              --success-color: #00d4aa;
              --warning-color: #ff6b35;
              --danger-color: #e94560;
              --text-light: #ffffff;
              --text-muted: #b8b8b8;
              --border-color: #2a2a3e;
              --card-bg: #1e1e2e;
              --code-bg: #2d2d3e;
              --gradient-primary: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
              --gradient-accent: linear-gradient(135deg, #0f3460 0%, #00d4aa 100%);
            }

            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }

            body {
              font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              background: var(--primary-color);
              color: var(--text-light);
              line-height: 1.6;
            }

            .container-fluid {
              padding: 0;
            }

            /* Header */
            .header {
              background: var(--gradient-primary);
              padding: 2rem 0;
              position: relative;
              overflow: hidden;
            }

            .header::before {
              content: '';
              position: absolute;
              top: 0;
              left: 0;
              right: 0;
              bottom: 0;
              background: 
                radial-gradient(circle at 20% 50%, rgba(31, 111, 235, 0.1) 0%, transparent 50%),
                radial-gradient(circle at 80% 80%, rgba(63, 185, 80, 0.1) 0%, transparent 50%);
              opacity: 1;
            }

            .header-content {
              position: relative;
              z-index: 2;
            }

            .logo {
              font-size: 2.8rem;
              font-weight: 800;
              color: var(--text-light);
              margin-bottom: 0.5rem;
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 1rem;
              letter-spacing: -0.5px;
            }

            .logo i {
              color: var(--accent-color);
              font-size: 2.5rem;
            }

            /* Navigation */
            .nav-section {
              background: var(--secondary-color);
              padding: 1rem 0;
              border-bottom: 1px solid var(--border-color);
            }

            .nav-link {
              color: var(--text-light);
              text-decoration: none;
              padding: 0.5rem 1rem;
              border-radius: 6px;
              transition: all 0.3s ease;
              border: 1px solid transparent;
              display: inline-flex;
              align-items: center;
              gap: 0.5rem;
              margin: 0.25rem;
            }

            .nav-link:hover {
              background: rgba(31, 111, 235, 0.1);
              color: var(--accent-color);
              border-color: var(--border-color);
              transform: translateY(-2px);
            }

            /* Breadcrumb */
            .breadcrumb {
              padding: 1rem 0;
              background: var(--secondary-color);
              border-bottom: 1px solid var(--border-color);
              font-size: 0.9rem;
            }

            .breadcrumb a {
              color: var(--accent-color);
              text-decoration: none;
              transition: color 0.3s ease;
            }

            .breadcrumb a:hover {
              color: var(--text-light);
            }

            .breadcrumb .separator {
              color: var(--text-muted);
              margin: 0 0.5rem;
            }

            /* Main Content */
            .main-content {
              padding: 3rem 0;
              background: var(--primary-color);
            }

            .content-wrapper {
              background: var(--card-bg);
              border: 1px solid var(--border-color);
              border-radius: 12px;
              padding: 2rem;
              margin: 0 auto;
              max-width: 1000px;
            }

            .content h1, .content h2, .content h3, .content h4, .content h5, .content h6 {
              color: var(--text-light);
              margin-top: 2rem;
              margin-bottom: 1rem;
              font-weight: 600;
            }

            .content h1 {
              font-size: 2.5rem;
              border-bottom: 3px solid var(--accent-color);
              padding-bottom: 1rem;
              margin-top: 0;
            }

            .content h2 {
              font-size: 2rem;
              border-bottom: 2px solid var(--border-color);
              padding-bottom: 0.5rem;
            }

            .content h3 {
              font-size: 1.5rem;
              color: var(--accent-color);
            }

            .content p {
              margin: 1rem 0;
              color: var(--text-light);
              line-height: 1.7;
            }

            .content ul, .content ol {
              margin: 1rem 0;
              padding-left: 2rem;
            }

            .content li {
              margin: 0.5rem 0;
              color: var(--text-light);
            }

            .content strong {
              color: var(--accent-color);
              font-weight: 600;
            }

            .content em {
              color: var(--text-muted);
              font-style: italic;
            }

            /* Code Styling */
            .content code { 
              background: var(--code-bg);
              color: var(--accent-color);
              padding: 0.2rem 0.4rem;
              border-radius: 4px;
              font-family: 'SF Mono', Monaco, 'Cascadia Code', 'Roboto Mono', Consolas, 'Courier New', monospace;
              font-size: 0.9rem;
              border: 1px solid var(--border-color);
            }

            .content pre { 
              background: var(--code-bg);
              border: 1px solid var(--border-color);
              border-radius: 8px;
              padding: 1.5rem;
              overflow-x: auto; 
              margin: 1.5rem 0;
              position: relative;
            }

            .content pre::before {
              content: '';
              position: absolute;
              top: 0;
              left: 0;
              right: 0;
              height: 3px;
              background: var(--gradient-accent);
            }

            .content pre code { 
              background: none; 
              border: none;
              padding: 0; 
              color: var(--text-light);
              font-size: 0.9rem;
              line-height: 1.5;
            }

            /* Tables */
            .content table { 
              border-collapse: collapse; 
              width: 100%; 
              margin: 1.5rem 0;
              background: var(--card-bg);
              border-radius: 8px;
              overflow: hidden;
              border: 1px solid var(--border-color);
            }

            .content th, .content td { 
              border: 1px solid var(--border-color);
              padding: 1rem;
              text-align: left; 
            }

            .content th { 
              background: var(--secondary-color);
              color: var(--accent-color);
              font-weight: 600;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }

            .content td {
              color: var(--text-light);
            }

            /* Blockquotes */
            .content blockquote {
              border-left: 4px solid var(--accent-color);
              margin: 1.5rem 0;
              padding: 1rem 1.5rem;
              background: var(--secondary-color);
              border-radius: 0 8px 8px 0;
              font-style: italic;
              color: var(--text-muted);
            }

            /* Links */
            .content a {
              color: var(--accent-color);
              text-decoration: none;
              transition: all 0.3s ease;
              border-bottom: 1px solid transparent;
            }

            .content a:hover {
              color: #58a6ff;
              border-bottom-color: var(--accent-color);
            }

            /* Responsive */
            @media (max-width: 768px) {
              .logo {
                font-size: 1.5rem;
              }
              
              .content-wrapper {
                padding: 1rem;
                margin: 0 1rem;
              }
              
              .content h1 {
                font-size: 2rem;
              }
              
              .content h2 {
                font-size: 1.5rem;
              }
            }

            /* Animations */
            @keyframes fadeInUp {
              from {
                opacity: 0;
                transform: translateY(30px);
              }
              to {
                opacity: 1;
                transform: translateY(0);
              }
            }

            .fade-in-up {
              animation: fadeInUp 0.6s ease-out;
            }

            /* Scrollbar */
            ::-webkit-scrollbar {
              width: 8px;
            }

            ::-webkit-scrollbar-track {
              background: var(--secondary-color);
            }

            ::-webkit-scrollbar-thumb {
              background: var(--accent-color);
              border-radius: 4px;
            }

            ::-webkit-scrollbar-thumb:hover {
              background: var(--success-color);
            }

            /* Syntax highlighting overrides */
            .hljs {
              background: var(--code-bg) !important;
              color: var(--text-light) !important;
            }

            .hljs-keyword {
              color: #ff6b35 !important;
            }

            .hljs-string {
              color: #00d4aa !important;
            }

            .hljs-comment {
              color: #666 !important;
            }

            .hljs-function {
              color: #e94560 !important;
            }

            .hljs-number {
              color: #ff6b35 !important;
            }
          </style>
        </head>
        <body>
          <div class="container-fluid">
            <!-- Header -->
            <div class="header">
              <div class="container">
                <div class="header-content text-center">
                  <div class="logo">
                    <i class="fas fa-code"></i>
                    <span>NestJS Microservice Boilerplate</span>
                  </div>
              <h1>${doc.displayName}</h1>
            </div>
              </div>
            </div>

            <!-- Navigation -->
            <div class="nav-section">
              <div class="container">
                <div class="text-center">
                  <a href="/docs" class="nav-link">
                    <i class="fas fa-home"></i>Documentation Hub
                  </a>
                  <a href="/api" class="nav-link">
                    <i class="fas fa-code"></i>API Docs
                  </a>
                  <a href="/docs/healthcheck" class="nav-link">
                    <i class="fas fa-heartbeat"></i>System Health
                  </a>
                </div>
              </div>
            </div>

            <!-- Breadcrumb -->
            <div class="breadcrumb">
              <div class="container">
                <a href="/docs">Documentation</a>
                <span class="separator">/</span>
                <span>${doc.displayName}</span>
            </div>
            </div>

            <!-- Main Content -->
            <div class="main-content">
              <div class="container">
                <div class="content-wrapper fade-in-up">
            <div class="content">
              ${doc.content}
            </div>
          </div>
              </div>
            </div>
          </div>

          <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
          <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.8.0/highlight.min.js"></script>
          <script>hljs.highlightAll();</script>
        </body>
        </html>
      `;

      res.send(html);
    } catch (error) {
      res.status(HttpStatus.NOT_FOUND).json({
        message: 'Document not found',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }
  }
}
