import { describe, expect, it } from "vitest";
import { buildDeptTree, deptNameMap, descendantIds, toTreeSelectData } from "./orgTree";
import type { OrgDept } from "@/types/domain";

const DEPTS: OrgDept[] = [
  { id: 1, parentId: null, path: "/1/", name: "总部", source: "DINGTALK" },
  { id: 2, parentId: 1, path: "/1/2/", name: "履约中心", source: "DINGTALK" },
  { id: 3, parentId: 2, path: "/1/2/3/", name: "华东网点", source: "MANUAL" },
  { id: 4, parentId: 1, path: "/1/4/", name: "客服中心", source: "DINGTALK" },
];

describe("utils/orgTree", () => {
  it("按 parentId 建树，根节点唯一", () => {
    const tree = buildDeptTree(DEPTS);
    expect(tree).toHaveLength(1);
    expect(tree[0].name).toBe("总部");
    expect(tree[0].children.map((node) => node.name)).toEqual(["履约中心", "客服中心"]);
    expect(tree[0].children[0].children[0].name).toBe("华东网点");
  });

  it("子树 ID 含自身（物化路径前缀匹配）", () => {
    expect(descendantIds(DEPTS, 2).sort()).toEqual([2, 3]);
    expect(descendantIds(DEPTS, 1).sort()).toEqual([1, 2, 3, 4]);
    expect(descendantIds(DEPTS, 999)).toEqual([]);
  });

  it("名称映射与 TreeSelect 结构", () => {
    expect(deptNameMap(DEPTS)[3]).toBe("华东网点");
    const options = toTreeSelectData(buildDeptTree(DEPTS));
    expect(options[0]).toMatchObject({ value: 1, title: "总部" });
    expect(options[0].children?.[0].value).toBe(2);
  });

  it("孤儿节点作为根节点返回，不丢数据", () => {
    const withOrphan = [
      ...DEPTS,
      { id: 9, parentId: 99, path: "/9/", name: "孤儿", source: "MANUAL" },
    ];
    const tree = buildDeptTree(withOrphan);
    expect(tree.map((node) => node.name)).toContain("孤儿");
  });
});
