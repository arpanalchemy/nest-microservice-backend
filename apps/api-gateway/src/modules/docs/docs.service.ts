import { Injectable } from '@nestjs/common';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';

@Injectable()
export class DocsService {
  private docsPath = join(process.cwd(), 'docs');

  getDocsList() {
    if (!existsSync(this.docsPath)) {
      return [];
    }

    const files = readdirSync(this.docsPath, { withFileTypes: true });
    return files
      .filter((file) => file.isFile() && file.name.endsWith('.md'))
      .map((file) => {
        const name = file.name.replace('.md', '');
        const displayName = this.getDisplayName(name);
        return {
          name,
          displayName,
          path: file.name,
        };
      })
      .sort((a, b) => {
        // Sort by number prefix if present
        const aNum = parseInt(a.name.split('-')[0]) || 999;
        const bNum = parseInt(b.name.split('-')[0]) || 999;
        return aNum - bNum;
      });
  }

  async getDocContent(filename: string) {
    const filePath = join(this.docsPath, `${filename}.md`);

    if (!existsSync(filePath)) {
      throw new Error('Document not found');
    }

    const content = readFileSync(filePath, 'utf-8');

    // Simple markdown to HTML conversion without external dependencies
    const html = this.convertMarkdownToHtml(content);

    return {
      frontMatter: {},
      content: html,
      filename,
      displayName: this.getDisplayName(filename),
    };
  }

  private convertMarkdownToHtml(markdown: string): string {
    // Simple markdown to HTML conversion with anchor support
    let html = markdown
      // Headers with anchor IDs
      .replace(/^### (.*$)/gim, (match, content) => {
        const id = content
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        return `<h3 id="${id}">${content}</h3>`;
      })
      .replace(/^## (.*$)/gim, (match, content) => {
        const id = content
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        return `<h2 id="${id}">${content}</h2>`;
      })
      .replace(/^# (.*$)/gim, (match, content) => {
        const id = content
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        return `<h1 id="${id}">${content}</h1>`;
      })
      // Bold
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      // Italic
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      // Code blocks
      .replace(
        /```(\w+)?\n([\s\S]*?)```/g,
        '<pre><code class="language-$1">$2</code></pre>',
      )
      // Inline code
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      // Links
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
      // Lists
      .replace(/^\* (.*$)/gim, '<li>$1</li>')
      .replace(/^\- (.*$)/gim, '<li>$1</li>')
      // Paragraphs
      .replace(/\n\n/g, '</p><p>')
      .replace(/^(?!<[h|li|p|pre|ul|ol]).*$/gm, '<p>$&</p>');

    // Wrap lists properly
    html = html.replace(/<li>.*?<\/li>/gs, (match) => {
      if (match.includes('<ul>') || match.includes('</ul>')) {
        return match;
      }
      return `<ul>${match}</ul>`;
    });

    // Clean up empty paragraphs
    html = html.replace(/<p><\/p>/g, '');

    return html;
  }

  private getDisplayName(filename: string): string {
    // Convert filename to display name for NestJS Microservice Boilerplate documentation
    const nameMap: { [key: string]: string } = {
      README: 'Getting Started Guide',
      'TENANT_MIGRATION_FIX': 'Tenant Migration Guide',
    };

    return (
      nameMap[filename] ||
      filename.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())
    );
  }

  getEmailSamples() {
    const mediaPath = join(process.cwd(), 'media');

    if (!existsSync(mediaPath)) {
      return [];
    }

    const files = readdirSync(mediaPath, { withFileTypes: true });
    return files
      .filter((file) => file.isFile() && file.name.endsWith('.png'))
      .map((file) => {
        const filename = file.name;
        const title = this.getEmailSampleTitle(filename);
        return {
          filename,
          title,
        };
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  private getEmailSampleTitle(filename: string): string {
    // Remove file extension and convert to title case
    return filename
      .replace(/\.[^/.]+$/, '') // Remove file extension
      .replace(/-/g, ' ') // Replace hyphens with spaces
      .replace(/\b\w/g, (l) => l.toUpperCase()); // Convert to title case
  }
}
