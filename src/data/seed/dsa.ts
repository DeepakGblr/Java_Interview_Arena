import { coding, mcq, type SeedQuestion } from './helpers'

const t = (args: string, expected: string, hidden = false) => ({ args, expected, hidden })

export const DSA: SeedQuestion[] = [
  coding('l01', 'DSA.HASHING', 'L1', 1, 'Two Sum',
    'Given an array of integers `nums` and an integer `target`, return the indices of the two numbers that add up to `target`, **in increasing order**. Exactly one solution exists, and you may not use the same element twice.',
    {
      signature: 'public int[] twoSum(int[] nums, int target)', methodName: 'twoSum', pattern: 'Hashing', expectedComplexity: 'O(n) time, O(n) space',
      constraints: ['2 ≤ nums.length ≤ 10^4', '-10^9 ≤ nums[i], target ≤ 10^9', 'Exactly one valid answer'],
      examples: [{ input: 'nums = [2,7,11,15], target = 9', output: '[0,1]', explanation: 'nums[0] + nums[1] = 9' }],
      tests: [t('new int[]{2,7,11,15}, 9', 'new int[]{0,1}'), t('new int[]{3,2,4}, 6', 'new int[]{1,2}'), t('new int[]{3,3}, 6', 'new int[]{0,1}', true),
        t('new int[]{-1,-2,-3,-4,-5}, -8', 'new int[]{2,4}', true), t('new int[]{0,4,3,0}, 0', 'new int[]{0,3}', true), t('new int[]{1000000000,5,-999999995}, 5', 'new int[]{0,2}', true)],
    },
    `import java.util.*;

class Solution {
    public int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            Integer j = seen.get(target - nums[i]);
            if (j != null) return new int[] { j, i };
            seen.put(nums[i], i);
        }
        throw new IllegalArgumentException("no solution");
    }
}`, ['A nested loop works but is O(n²). Can you remember what you have seen?', 'Store value → index in a HashMap and look up target − nums[i].']),

  coding('l02', 'DSA.STACKS_QUEUES', 'L1', 1, 'Valid Parentheses',
    'Given a string containing only `()[]{}`, return `true` if every bracket is closed by the same type in the correct order.',
    {
      signature: 'public boolean isValid(String s)', methodName: 'isValid', pattern: 'Stack', expectedComplexity: 'O(n) time, O(n) space',
      constraints: ['1 ≤ s.length ≤ 10^4'],
      examples: [{ input: 's = "()[]{}"', output: 'true' }, { input: 's = "(]"', output: 'false' }],
      tests: [t('"()[]{}"', 'true'), t('"(]"', 'false'), t('"([{}])"', 'true', true), t('"(("', 'false', true), t('"){"', 'false', true), t('"([)]"', 'false', true)],
    },
    `import java.util.*;

class Solution {
    public boolean isValid(String s) {
        Deque<Character> stack = new ArrayDeque<>();
        for (char c : s.toCharArray()) {
            switch (c) {
                case '(' -> stack.push(')');
                case '[' -> stack.push(']');
                case '{' -> stack.push('}');
                default -> { if (stack.isEmpty() || stack.pop() != c) return false; }
            }
        }
        return stack.isEmpty();
    }
}`, ['What data structure gives you the most recent unmatched opener?', 'Push the expected closer; on a closer, pop and compare.']),

  coding('l03', 'DSA.SLIDING_WINDOW', 'L2', 2, 'Longest Substring Without Repeating Characters',
    'Return the length of the longest substring of `s` that contains no repeated characters.',
    {
      signature: 'public int lengthOfLongestSubstring(String s)', methodName: 'lengthOfLongestSubstring', pattern: 'Sliding window', expectedComplexity: 'O(n) time, O(min(n, alphabet)) space',
      constraints: ['0 ≤ s.length ≤ 5·10^4', 's consists of ASCII characters'],
      examples: [{ input: 's = "abcabcbb"', output: '3', explanation: '"abc"' }],
      tests: [t('"abcabcbb"', '3'), t('"bbbbb"', '1'), t('"pwwkew"', '3', true), t('""', '0', true), t('"abba"', '2', true), t('" "', '1', true), t('"dvdf"', '3', true)],
    },
    `import java.util.*;

class Solution {
    public int lengthOfLongestSubstring(String s) {
        int[] last = new int[128];
        Arrays.fill(last, -1);
        int best = 0, start = 0;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (last[c] >= start) start = last[c] + 1;
            last[c] = i;
            best = Math.max(best, i - start + 1);
        }
        return best;
    }
}`, ['Keep a window [start, i] with unique characters.', 'When you see a repeat inside the window, jump start past its previous index.']),

  coding('l04', 'DSA.ARRAYS_STRINGS', 'L2', 2, 'Product of Array Except Self',
    'Return an array `answer` where `answer[i]` is the product of all elements of `nums` except `nums[i]`, **without using division**, in O(n).',
    {
      signature: 'public int[] productExceptSelf(int[] nums)', methodName: 'productExceptSelf', pattern: 'Prefix/suffix products', expectedComplexity: 'O(n) time, O(1) extra space (output excluded)',
      constraints: ['2 ≤ nums.length ≤ 10^5', 'Products fit in a 32-bit int'],
      examples: [{ input: 'nums = [1,2,3,4]', output: '[24,12,8,6]' }],
      tests: [t('new int[]{1,2,3,4}', 'new int[]{24,12,8,6}'), t('new int[]{-1,1,0,-3,3}', 'new int[]{0,0,9,0,0}'), t('new int[]{2,3}', 'new int[]{3,2}', true),
        t('new int[]{0,0}', 'new int[]{0,0}', true), t('new int[]{5,1,1,1}', 'new int[]{1,5,5,5}', true)],
    },
    `class Solution {
    public int[] productExceptSelf(int[] nums) {
        int n = nums.length;
        int[] out = new int[n];
        out[0] = 1;
        for (int i = 1; i < n; i++) out[i] = out[i - 1] * nums[i - 1];
        int suffix = 1;
        for (int i = n - 1; i >= 0; i--) {
            out[i] *= suffix;
            suffix *= nums[i];
        }
        return out;
    }
}`, ['answer[i] = (product of everything left of i) × (product of everything right of i).', 'Build prefix products in the output array, then multiply by a running suffix.']),

  coding('l05', 'DSA.INTERVALS', 'L3', 2, 'Merge Intervals',
    'Given an array of intervals `[start, end]`, merge all overlapping intervals and return them **sorted by start**. Touching intervals (`[1,4]` and `[4,5]`) overlap.',
    {
      signature: 'public int[][] merge(int[][] intervals)', methodName: 'merge', pattern: 'Sort + sweep', expectedComplexity: 'O(n log n) time',
      constraints: ['1 ≤ intervals.length ≤ 10^4', '0 ≤ start ≤ end ≤ 10^4'],
      examples: [{ input: '[[1,3],[2,6],[8,10],[15,18]]', output: '[[1,6],[8,10],[15,18]]' }],
      tests: [t('new int[][]{{1,3},{2,6},{8,10},{15,18}}', 'new int[][]{{1,6},{8,10},{15,18}}'), t('new int[][]{{1,4},{4,5}}', 'new int[][]{{1,5}}'),
        t('new int[][]{{1,4},{0,4}}', 'new int[][]{{0,4}}', true), t('new int[][]{{1,4},{2,3}}', 'new int[][]{{1,4}}', true),
        t('new int[][]{{5,6},{1,2}}', 'new int[][]{{1,2},{5,6}}', true), t('new int[][]{{2,3},{4,5},{6,7},{8,9},{1,10}}', 'new int[][]{{1,10}}', true)],
    },
    `import java.util.*;

class Solution {
    public int[][] merge(int[][] intervals) {
        int[][] sorted = intervals.clone();
        Arrays.sort(sorted, Comparator.comparingInt(a -> a[0]));
        List<int[]> out = new ArrayList<>();
        for (int[] cur : sorted) {
            if (!out.isEmpty() && out.get(out.size() - 1)[1] >= cur[0]) {
                int[] last = out.get(out.size() - 1);
                last[1] = Math.max(last[1], cur[1]);
            } else {
                out.add(new int[] { cur[0], cur[1] });
            }
        }
        return out.toArray(new int[0][]);
    }
}`, ['Sort by start first.', 'Compare each interval with the last merged one; extend its end if they overlap.']),

  coding('l06', 'DSA.HEAPS', 'L3', 3, 'Top K Frequent Elements',
    'Return the `k` most frequent elements of `nums`, ordered by **frequency descending, then value ascending** for ties.',
    {
      signature: 'public int[] topKFrequent(int[] nums, int k)', methodName: 'topKFrequent', pattern: 'Heap / bucket sort', expectedComplexity: 'O(n log k) with a heap (or O(n) bucket sort)',
      constraints: ['1 ≤ nums.length ≤ 10^5', '1 ≤ k ≤ number of distinct elements'],
      examples: [{ input: 'nums = [1,1,1,2,2,3], k = 2', output: '[1,2]' }],
      tests: [t('new int[]{1,1,1,2,2,3}, 2', 'new int[]{1,2}'), t('new int[]{1}, 1', 'new int[]{1}'), t('new int[]{4,4,5,5,6}, 2', 'new int[]{4,5}', true),
        t('new int[]{-1,-1,2,2,2,3,3,3}, 3', 'new int[]{2,3,-1}', true), t('new int[]{7,8,9}, 3', 'new int[]{7,8,9}', true)],
    },
    `import java.util.*;

class Solution {
    public int[] topKFrequent(int[] nums, int k) {
        Map<Integer, Integer> freq = new HashMap<>();
        for (int n : nums) freq.merge(n, 1, Integer::sum);
        // min-heap of size k: weakest = lowest frequency, then largest value
        PriorityQueue<Map.Entry<Integer, Integer>> heap = new PriorityQueue<>(
            (a, b) -> a.getValue().equals(b.getValue()) ? Integer.compare(b.getKey(), a.getKey()) : Integer.compare(a.getValue(), b.getValue()));
        for (Map.Entry<Integer, Integer> e : freq.entrySet()) {
            heap.offer(e);
            if (heap.size() > k) heap.poll();
        }
        int[] out = new int[k];
        for (int i = k - 1; i >= 0; i--) out[i] = heap.poll().getKey();
        return out;
    }
}`, ['Count frequencies first.', 'Keep a min-heap of size k with a comparator that matches the required tie-break.']),

  coding('l07', 'DSA.GRAPHS', 'L3', 2, 'Number of Islands',
    'Given an `m × n` grid of `\'1\'` (land) and `\'0\'` (water), return the number of islands. Islands connect horizontally or vertically.',
    {
      signature: 'public int numIslands(char[][] grid)', methodName: 'numIslands', pattern: 'BFS/DFS flood fill', expectedComplexity: 'O(m·n) time',
      constraints: ['1 ≤ m, n ≤ 300'],
      examples: [{ input: '[["1","1","0"],["1","0","0"],["0","0","1"]]', output: '2' }],
      tests: [t("new char[][]{{'1','1','0','0'},{'1','1','0','0'},{'0','0','1','0'},{'0','0','0','1'}}", '3'), t("new char[][]{{'1','1','1'},{'0','1','0'},{'1','1','1'}}", '1'),
        t("new char[][]{{'0'}}", '0', true), t("new char[][]{{'1','0','1','0','1'}}", '3', true), t("new char[][]{{'1'},{'0'},{'1'},{'1'}}", '2', true)],
    },
    `import java.util.*;

class Solution {
    public int numIslands(char[][] grid) {
        int count = 0;
        for (int r = 0; r < grid.length; r++)
            for (int c = 0; c < grid[0].length; c++)
                if (grid[r][c] == '1') { count++; sink(grid, r, c); }
        return count;
    }

    private void sink(char[][] g, int r0, int c0) {
        Deque<int[]> stack = new ArrayDeque<>();
        stack.push(new int[] { r0, c0 });
        g[r0][c0] = '0';
        int[][] dirs = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } };
        while (!stack.isEmpty()) {
            int[] p = stack.pop();
            for (int[] d : dirs) {
                int r = p[0] + d[0], c = p[1] + d[1];
                if (r >= 0 && c >= 0 && r < g.length && c < g[0].length && g[r][c] == '1') {
                    g[r][c] = '0';
                    stack.push(new int[] { r, c });
                }
            }
        }
    }
}`, ['Every time you find unvisited land, you found a new island.', 'Flood-fill it (DFS/BFS) so you do not count it again; an explicit stack avoids recursion depth issues.']),

  coding('l08', 'DSA.BINARY_SEARCH', 'L3', 3, 'Search in Rotated Sorted Array',
    'A sorted array of **distinct** integers was rotated at an unknown pivot. Return the index of `target`, or `-1`, in O(log n).',
    {
      signature: 'public int search(int[] nums, int target)', methodName: 'search', pattern: 'Modified binary search', expectedComplexity: 'O(log n) time',
      constraints: ['1 ≤ nums.length ≤ 5000', 'All values distinct'],
      examples: [{ input: 'nums = [4,5,6,7,0,1,2], target = 0', output: '4' }],
      tests: [t('new int[]{4,5,6,7,0,1,2}, 0', '4'), t('new int[]{4,5,6,7,0,1,2}, 3', '-1'), t('new int[]{1}, 0', '-1', true), t('new int[]{1}, 1', '0', true),
        t('new int[]{5,1,3}, 5', '0', true), t('new int[]{3,1}, 1', '1', true), t('new int[]{6,7,1,2,3,4,5}, 7', '1', true)],
    },
    `class Solution {
    public int search(int[] nums, int target) {
        int lo = 0, hi = nums.length - 1;
        while (lo <= hi) {
            int mid = (lo + hi) >>> 1;
            if (nums[mid] == target) return mid;
            if (nums[lo] <= nums[mid]) {          // left half sorted
                if (nums[lo] <= target && target < nums[mid]) hi = mid - 1; else lo = mid + 1;
            } else {                               // right half sorted
                if (nums[mid] < target && target <= nums[hi]) lo = mid + 1; else hi = mid - 1;
            }
        }
        return -1;
    }
}`, ['At any mid, one half is always sorted.', 'Check whether the target lies inside the sorted half to decide which way to go.']),

  coding('l09', 'DSA.DP', 'L3', 3, 'Coin Change',
    'Return the fewest number of coins needed to make `amount`, or `-1` if impossible. You have unlimited coins of each denomination.',
    {
      signature: 'public int coinChange(int[] coins, int amount)', methodName: 'coinChange', pattern: 'Unbounded knapsack DP', expectedComplexity: 'O(amount × coins) time, O(amount) space',
      constraints: ['1 ≤ coins.length ≤ 12', '0 ≤ amount ≤ 10^4'],
      examples: [{ input: 'coins = [1,2,5], amount = 11', output: '3', explanation: '5 + 5 + 1' }],
      tests: [t('new int[]{1,2,5}, 11', '3'), t('new int[]{2}, 3', '-1'), t('new int[]{1}, 0', '0', true), t('new int[]{186,419,83,408}, 6249', '20', true),
        t('new int[]{2,5,10,1}, 27', '4', true), t('new int[]{3,7}, 5', '-1', true)],
    },
    `import java.util.*;

class Solution {
    public int coinChange(int[] coins, int amount) {
        int[] dp = new int[amount + 1];
        Arrays.fill(dp, amount + 1);
        dp[0] = 0;
        for (int a = 1; a <= amount; a++)
            for (int c : coins)
                if (c <= a) dp[a] = Math.min(dp[a], dp[a - c] + 1);
        return dp[amount] > amount ? -1 : dp[amount];
    }
}`, ['Greedy fails (e.g. coins [1,3,4], amount 6).', 'dp[a] = min over coins of dp[a − coin] + 1.']),

  coding('l10', 'DSA.STACKS_QUEUES', 'L3', 2, 'Daily Temperatures',
    'For each day, return how many days you must wait for a warmer temperature (0 if never).',
    {
      signature: 'public int[] dailyTemperatures(int[] temperatures)', methodName: 'dailyTemperatures', pattern: 'Monotonic stack', expectedComplexity: 'O(n) time',
      constraints: ['1 ≤ n ≤ 10^5', '30 ≤ t ≤ 100'],
      examples: [{ input: '[73,74,75,71,69,72,76,73]', output: '[1,1,4,2,1,1,0,0]' }],
      tests: [t('new int[]{73,74,75,71,69,72,76,73}', 'new int[]{1,1,4,2,1,1,0,0}'), t('new int[]{30,40,50,60}', 'new int[]{1,1,1,0}'),
        t('new int[]{30,60,90}', 'new int[]{1,1,0}', true), t('new int[]{90,80,70}', 'new int[]{0,0,0}', true), t('new int[]{50,50,51}', 'new int[]{2,1,0}', true)],
    },
    `import java.util.*;

class Solution {
    public int[] dailyTemperatures(int[] t) {
        int[] out = new int[t.length];
        Deque<Integer> stack = new ArrayDeque<>(); // indices with decreasing temperatures
        for (int i = 0; i < t.length; i++) {
            while (!stack.isEmpty() && t[stack.peek()] < t[i]) {
                int j = stack.pop();
                out[j] = i - j;
            }
            stack.push(i);
        }
        return out;
    }
}`, ['Brute force is O(n²).', 'Keep a stack of indices still waiting for a warmer day; pop when today is warmer.']),

  coding('l11', 'DSA.GRAPHS', 'L3', 3, 'Course Schedule',
    'There are `numCourses` courses `0..n-1` and pairs `[a, b]` meaning you must take `b` before `a`. Return `true` if you can finish all courses.',
    {
      signature: 'public boolean canFinish(int numCourses, int[][] prerequisites)', methodName: 'canFinish', pattern: 'Topological sort (Kahn)', expectedComplexity: 'O(V + E) time',
      constraints: ['1 ≤ numCourses ≤ 2000', '0 ≤ prerequisites.length ≤ 5000'],
      examples: [{ input: 'numCourses = 2, prerequisites = [[1,0]]', output: 'true' }, { input: '2, [[1,0],[0,1]]', output: 'false' }],
      tests: [t('2, new int[][]{{1,0}}', 'true'), t('2, new int[][]{{1,0},{0,1}}', 'false'), t('3, new int[][]{}', 'true', true),
        t('4, new int[][]{{1,0},{2,1},{3,2},{1,3}}', 'false', true), t('5, new int[][]{{1,0},{2,0},{3,1},{3,2},{4,3}}', 'true', true)],
    },
    `import java.util.*;

class Solution {
    public boolean canFinish(int numCourses, int[][] prerequisites) {
        List<List<Integer>> next = new ArrayList<>();
        for (int i = 0; i < numCourses; i++) next.add(new ArrayList<>());
        int[] indeg = new int[numCourses];
        for (int[] p : prerequisites) { next.get(p[1]).add(p[0]); indeg[p[0]]++; }
        Deque<Integer> q = new ArrayDeque<>();
        for (int i = 0; i < numCourses; i++) if (indeg[i] == 0) q.add(i);
        int done = 0;
        while (!q.isEmpty()) {
            int c = q.poll();
            done++;
            for (int n : next.get(c)) if (--indeg[n] == 0) q.add(n);
        }
        return done == numCourses;
    }
}`, ['This is cycle detection in a directed graph.', 'Kahn\'s algorithm: repeatedly take courses with in-degree 0.']),

  coding('l12', 'DSA.BACKTRACKING', 'L3', 2, 'Generate Parentheses',
    'Return all combinations of `n` pairs of well-formed parentheses, **in lexicographic order** (`(` < `)`).',
    {
      signature: 'public List<String> generateParenthesis(int n)', methodName: 'generateParenthesis', pattern: 'Backtracking', expectedComplexity: 'O(4^n / √n) — Catalan number of results',
      constraints: ['1 ≤ n ≤ 8'],
      examples: [{ input: 'n = 2', output: '["(())","()()"]' }],
      tests: [t('1', 'List.of("()")'), t('2', 'List.of("(())", "()()")'), t('3', 'List.of("((()))", "(()())", "(())()", "()(())", "()()()")', true),
        t('4', 'List.of("(((())))", "((()()))", "((())())", "((()))()", "(()(()))", "(()()())", "(()())()", "(())(())", "(())()()", "()((()))", "()(()())", "()(())()", "()()(())", "()()()()")', true)],
    },
    `import java.util.*;

class Solution {
    public List<String> generateParenthesis(int n) {
        List<String> out = new ArrayList<>();
        build(new StringBuilder(), 0, 0, n, out);
        return out; // trying '(' before ')' yields lexicographic order
    }

    private void build(StringBuilder sb, int open, int close, int n, List<String> out) {
        if (sb.length() == 2 * n) { out.add(sb.toString()); return; }
        if (open < n) { sb.append('('); build(sb, open + 1, close, n, out); sb.deleteCharAt(sb.length() - 1); }
        if (close < open) { sb.append(')'); build(sb, open, close + 1, n, out); sb.deleteCharAt(sb.length() - 1); }
    }
}`, ['Track how many opens and closes you have used.', 'You may add ")" only when close < open; exploring "(" first gives lexicographic order.']),

  coding('l13', 'DSA.INTERVALS', 'L3', 3, 'Meeting Rooms II',
    'Given meeting intervals `[start, end)`, return the minimum number of rooms required. A meeting ending at time t frees the room for one starting at t.',
    {
      signature: 'public int minMeetingRooms(int[][] intervals)', methodName: 'minMeetingRooms', pattern: 'Sort + min-heap (or sweep line)', expectedComplexity: 'O(n log n) time',
      constraints: ['1 ≤ intervals.length ≤ 10^4'],
      examples: [{ input: '[[0,30],[5,10],[15,20]]', output: '2' }],
      tests: [t('new int[][]{{0,30},{5,10},{15,20}}', '2'), t('new int[][]{{7,10},{2,4}}', '1'), t('new int[][]{{1,5},{5,10}}', '1', true),
        t('new int[][]{{1,10},{2,9},{3,8},{4,7}}', '4', true), t('new int[][]{{9,10},{4,9},{4,17}}', '2', true)],
    },
    `import java.util.*;

class Solution {
    public int minMeetingRooms(int[][] intervals) {
        int[][] sorted = intervals.clone();
        Arrays.sort(sorted, Comparator.comparingInt(a -> a[0]));
        PriorityQueue<Integer> ends = new PriorityQueue<>();
        for (int[] m : sorted) {
            if (!ends.isEmpty() && ends.peek() <= m[0]) ends.poll();
            ends.offer(m[1]);
        }
        return ends.size();
    }
}`, ['Process meetings by start time.', 'Keep a min-heap of end times; reuse the room that frees up earliest.']),

  coding('l14', 'DSA.GRAPHS', 'L4', 3, 'Network Delay Time (Dijkstra)',
    '`times[i] = [u, v, w]` is a directed edge from node u to v taking w ms; nodes are `1..n`. A signal starts at node `k`. Return the time for all nodes to receive it, or `-1` if some node is unreachable.',
    {
      signature: 'public int networkDelayTime(int[][] times, int n, int k)', methodName: 'networkDelayTime', pattern: 'Dijkstra with a priority queue', expectedComplexity: 'O(E log V) time',
      constraints: ['1 ≤ n ≤ 100', '1 ≤ times.length ≤ 6000', '0 ≤ w ≤ 100'],
      examples: [{ input: 'times = [[2,1,1],[2,3,1],[3,4,1]], n = 4, k = 2', output: '2' }],
      tests: [t('new int[][]{{2,1,1},{2,3,1},{3,4,1}}, 4, 2', '2'), t('new int[][]{{1,2,1}}, 2, 1', '1'), t('new int[][]{{1,2,1}}, 2, 2', '-1', true),
        t('new int[][]{{1,2,10},{1,3,1},{3,2,2}}, 3, 1', '3', true), t('new int[][]{{1,2,1},{2,3,2},{1,3,4}}, 3, 1', '3', true)],
    },
    `import java.util.*;

class Solution {
    public int networkDelayTime(int[][] times, int n, int k) {
        List<List<int[]>> adj = new ArrayList<>();
        for (int i = 0; i <= n; i++) adj.add(new ArrayList<>());
        for (int[] e : times) adj.get(e[0]).add(new int[] { e[1], e[2] });
        int[] dist = new int[n + 1];
        Arrays.fill(dist, Integer.MAX_VALUE);
        dist[k] = 0;
        PriorityQueue<int[]> pq = new PriorityQueue<>(Comparator.comparingInt(a -> a[1]));
        pq.add(new int[] { k, 0 });
        while (!pq.isEmpty()) {
            int[] cur = pq.poll();
            if (cur[1] > dist[cur[0]]) continue;
            for (int[] e : adj.get(cur[0])) {
                int nd = cur[1] + e[1];
                if (nd < dist[e[0]]) { dist[e[0]] = nd; pq.add(new int[] { e[0], nd }); }
            }
        }
        int max = 0;
        for (int i = 1; i <= n; i++) {
            if (dist[i] == Integer.MAX_VALUE) return -1;
            max = Math.max(max, dist[i]);
        }
        return max;
    }
}`, ['Shortest paths from one source with non-negative weights.', 'Dijkstra: a min-heap of (node, distance); skip stale entries.']),

  mcq('l15', 'DSA.LINKED_LISTS', 'L1', 2,
    'How do you detect a cycle in a singly linked list in O(1) extra space?',
    ['Store visited nodes in a HashSet', 'Floyd\'s tortoise and hare: a slow pointer moves 1 step, a fast one 2; they meet if there is a cycle', 'Reverse the list', 'Sort the nodes'],
    1,
    ['Correct, but O(n) space.', 'If a cycle exists the fast pointer laps the slow one; the meeting point also helps find the cycle start.', 'Destructive, and not reliable for detection.', 'Not applicable.']),
  mcq('l16', 'DSA.TREES_BST', 'L2', 2,
    'An in-order traversal of a valid binary search tree produces:',
    ['Values in insertion order', 'Values in sorted (non-decreasing) order', 'Level-by-level order', 'Reverse sorted order'],
    1,
    ['No.', 'Left, node, right visits a BST\'s keys in sorted order, which is a quick way to validate a BST.', 'That is BFS.', 'That would be right, node, left.']),
  mcq('l17', 'DSA.HEAPS', 'L3', 2,
    'What is the time complexity of building a binary heap from n unsorted elements with bottom-up heapify?',
    ['O(n log n)', 'O(n)', 'O(log n)', 'O(n²)'],
    1,
    ['That is n successive inserts.', 'Sift-down from the last internal node: most nodes are near the leaves, so the sum is O(n).', 'Too small.', 'Too large.']),
  mcq('l18', 'DSA.DP', 'L3', 3,
    'Which property must a problem have for dynamic programming to apply?',
    ['Greedy choice property only', 'Optimal substructure and overlapping subproblems', 'Sorted input', 'A graph structure'],
    1,
    ['Greedy algorithms need the greedy choice property instead.', 'Optimal solutions are built from optimal sub-solutions, and the same subproblems repeat (so memoise or tabulate).', 'Not required.', 'Not required.']),
  mcq('l19', 'DSA.BINARY_SEARCH', 'L2', 2,
    'Why write `mid = lo + (hi - lo) / 2` (or `(lo + hi) >>> 1`) instead of `(lo + hi) / 2` in Java?',
    ['It is faster', 'To avoid int overflow when lo + hi exceeds Integer.MAX_VALUE', 'To round up', 'It is required by the JLS'],
    1,
    ['There is no meaningful speed difference.', 'lo + hi can overflow and go negative on large arrays (the famous JDK binarySearch bug).', 'Both round down for non-negative values.', 'No.']),
  mcq('l20', 'DSA.GREEDY', 'L3', 3,
    'You must pick the maximum number of non-overlapping intervals. Which greedy rule is optimal?',
    ['Pick the shortest intervals first', 'Sort by end time and always take the next interval that starts after the last chosen end', 'Sort by start time and take the earliest start', 'Pick intervals with the fewest overlaps'],
    1,
    ['A counterexample exists.', 'Earliest finish leaves the most room for the rest (an exchange argument proves it).', 'An early long interval can block many.', 'Not optimal in general.']),
]
