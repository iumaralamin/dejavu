const fs = require('fs');
const path = require('path');

const packageJsonPath = path.join(__dirname, 'package.json');
const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
const dependencies = Object.keys(pkg.dependencies || {});

// A set of directories and files to scan
const scanPaths = ['App.js', 'index.js', 'src', 'app', 'components', 'screens', 'hooks', 'utils', 'navigation', 'context', 'config', 'styles', 'assets'];

function getAllFiles(dirPath, arrayOfFiles) {
  if (!fs.existsSync(dirPath)) return arrayOfFiles;
  
  const stat = fs.statSync(dirPath);
  if (stat.isFile()) {
    if (dirPath.match(/\.(js|jsx|ts|tsx)$/)) {
      arrayOfFiles.push(dirPath);
    }
    return arrayOfFiles;
  }
  
  const files = fs.readdirSync(dirPath);
  files.forEach(function(file) {
    const fullPath = path.join(dirPath, file);
    if (fs.statSync(fullPath).isDirectory()) {
      if (!fullPath.includes('node_modules') && !fullPath.includes('.expo') && !fullPath.includes('cloudinary-delete-server')) {
        arrayOfFiles = getAllFiles(fullPath, arrayOfFiles);
      }
    } else {
      if (fullPath.match(/\.(js|jsx|ts|tsx)$/)) {
        arrayOfFiles.push(fullPath);
      }
    }
  });

  return arrayOfFiles;
}

let allJsFiles = [];
scanPaths.forEach(p => {
  const fullPath = path.join(__dirname, p);
  allJsFiles = getAllFiles(fullPath, allJsFiles);
});

// Remove duplicates
allJsFiles = [...new Set(allJsFiles)];

console.log(`Scanning ${allJsFiles.length} files...`);

const usedDeps = new Set();

allJsFiles.forEach(file => {
  const content = fs.readFileSync(file, 'utf8');
  dependencies.forEach(dep => {
    // Regex to match `import ... from 'dep'` or `require('dep')`
    // Also matching sub-paths like `import ... from 'dep/subpath'`
    // Escape regex characters in dep name
    const safeDep = dep.replace(/\//g, '\\/').replace(/\./g, '\\.');
    const importRegex = new RegExp(`from\\s+['"]${safeDep}(/.*)?['"]`, 'g');
    const requireRegex = new RegExp(`require\\s*\\(\\s*['"]${safeDep}(/.*)?['"]\\s*\\)`, 'g');
    
    if (importRegex.test(content) || requireRegex.test(content)) {
      usedDeps.add(dep);
    }
  });
});

console.log('--- Unused Dependencies ---');
dependencies.forEach(dep => {
  if (!usedDeps.has(dep)) {
    console.log(dep);
  }
});
