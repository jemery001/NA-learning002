import type { OrgDept } from "@/types/domain";

/** 组织树工具（纯函数）：后端存物化路径 path，前端按 parentId 建树、按 path 取子树 */

export interface DeptNode extends OrgDept {
  children: DeptNode[];
}

export function buildDeptTree(depts: OrgDept[]): DeptNode[] {
  const nodes = new Map<number, DeptNode>();
  depts.forEach((dept) => nodes.set(dept.id, { ...dept, children: [] }));
  const roots: DeptNode[] = [];
  nodes.forEach((node) => {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  });
  const sortRecursive = (list: DeptNode[]) => {
    list.sort((a, b) => (a.sortNo ?? 0) - (b.sortNo ?? 0) || a.id - b.id);
    list.forEach((item) => sortRecursive(item.children));
  };
  sortRecursive(roots);
  return roots;
}

/** 子树 ID（含自身）：用物化路径前缀匹配，避免递归查询 */
export function descendantIds(depts: OrgDept[], rootId: number): number[] {
  const root = depts.find((dept) => dept.id === rootId);
  if (!root) return [];
  return depts.filter((dept) => dept.path.startsWith(root.path)).map((dept) => dept.id);
}

export function deptNameMap(depts: OrgDept[]): Record<number, string> {
  return Object.fromEntries(depts.map((dept) => [dept.id, dept.name]));
}

export interface DeptTreeOption {
  value: number;
  title: string;
  children?: DeptTreeOption[];
}

export function toTreeSelectData(nodes: DeptNode[]): DeptTreeOption[] {
  return nodes.map((node) => ({
    value: node.id,
    title: node.name,
    children: node.children.length > 0 ? toTreeSelectData(node.children) : undefined,
  }));
}

export interface AntdTreeNode {
  key: number;
  title: string;
  children?: AntdTreeNode[];
}

/** antd Tree 的 treeData（key 必填） */
export function toAntdTreeData(nodes: DeptNode[]): AntdTreeNode[] {
  return nodes.map((node) => ({
    key: node.id,
    title: node.name,
    children: node.children.length > 0 ? toAntdTreeData(node.children) : undefined,
  }));
}
