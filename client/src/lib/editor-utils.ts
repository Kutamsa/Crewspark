
export type EditorLanguage = 'javascript' | 'typescript' | 'python' | 'java' | 'csharp' | 'cpp' | 'go' | 'html' | 'css' | 'sql' | 'plaintext';

export const mapStackToLanguage = (stack?: string): EditorLanguage => {
    if (!stack) return 'javascript';
    const s = stack.toLowerCase();

    if (s.includes('react') || s.includes('node') || s.includes('video') || s.includes('vue') || s.includes('next')) {
        return s.includes('ts') || s.includes('type') ? 'typescript' : 'javascript';
    }
    if (s.includes('python') || s.includes('django') || s.includes('flask')) return 'python';
    if (s.includes('java') || s.includes('spring')) return 'java';
    if (s.includes('c#') || s.includes('dotnet') || s.includes('.net')) return 'csharp';
    if (s.includes('c++') || s.includes('cpp')) return 'cpp';
    if (s.includes('go') || s.includes('golang')) return 'go';
    if (s.includes('html')) return 'html';
    if (s.includes('css')) return 'css';
    if (s.includes('sql') || s.includes('postgres') || s.includes('mysql')) return 'sql';

    return 'javascript'; // Default
};

export const getStarterCode = (language: EditorLanguage): string => {
    switch (language) {
        case 'javascript':
            return `// Javascript Solution
function solve(input) {
  // Your code here
  return input;
}

// Example usage
console.log(solve("Hello World"));
`;
        case 'typescript':
            return `// TypeScript Solution
function solve(input: string): string {
  // Your code here
  return input;
}

// Example usage
console.log(solve("Hello World"));
`;
        case 'python':
            return `# Python Solution
def solve(input_data):
    # Your code here
    return input_data

# Example usage
print(solve("Hello World"))
`;
        case 'java':
            return `// Java Solution
public class Solution {
    public static String solve(String input) {
        // Your code here
        return input;
    }

    public static void main(String[] args) {
        System.out.println(solve("Hello World"));
    }
}
`;
        case 'csharp':
            return `// C# Solution
using System;

public class Solution {
    public static string Solve(string input) {
        // Your code here
        return input;
    }

    public static void Main(string[] args) {
        Console.WriteLine(Solve("Hello World"));
    }
}
`;
        case 'cpp':
            return `// C++ Solution
#include <iostream>
#include <string>

std::string solve(std::string input) {
    // Your code here
    return input;
}

int main() {
    std::cout << solve("Hello World") << std::endl;
    return 0;
}
`;
        case 'go':
            return `// Go Solution
package main

import "fmt"

func solve(input string) string {
    // Your code here
    return input
}

func main() {
    fmt.Println(solve("Hello World"))
}
`;
        case 'sql':
            return `-- SQL Query
SELECT * FROM table_name;
`;
        case 'html':
            return `<!-- HTML Structure -->
<div id="app">
  <h1>Hello World</h1>
</div>
`;
        default:
            return `// Start coding here...`;
    }
};
