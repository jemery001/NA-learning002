import { Button, Dialog, List, Tag } from "antd-mobile";
import { useNavigate } from "react-router";
import { authStore } from "@/stores/auth";
import { useAuth } from "@/stores/useAuth";

/** 我的：账号信息与退出登录 */
export default function ProfilePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const logout = async () => {
    const confirmed = await Dialog.confirm({ content: "确认退出登录？" });
    if (!confirmed) return;
    await authStore.logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="page">
      <h2 style={{ fontSize: 20, margin: "4px 0 12px" }}>我的</h2>

      <div className="card">
        <p className="card__title">{user?.name ?? "未登录"}</p>
        <p className="card__meta" style={{ marginBottom: 8 }}>
          {user?.type === "INTERNAL" ? "组织内员工（钉钉）" : "组织外学员（手机号）"}
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {(user?.roles ?? []).map((role) => (
            <Tag key={role} fill="outline">
              {role}
            </Tag>
          ))}
        </div>
      </div>

      <List header="账号">
        <List.Item extra={user?.accountId ?? "-"}>账号 ID</List.Item>
        <List.Item extra={user?.scope ?? "-"}>数据范围</List.Item>
      </List>

      <div style={{ marginTop: 16 }}>
        <Button block color="danger" fill="outline" onClick={logout}>
          退出登录
        </Button>
      </div>
    </div>
  );
}
