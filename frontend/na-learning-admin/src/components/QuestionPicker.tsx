import { useEffect, useState } from "react";
import { Modal, Table, Tag, Typography } from "antd";
import type { Key } from "react";
import { QUESTION_TYPES, questionApi } from "@/network";
import type { Question } from "@/types/domain";

const TYPE_LABEL = Object.fromEntries(QUESTION_TYPES.map((item) => [item.value, item.label]));

interface QuestionPickerProps {
  open: boolean;
  selected: number[];
  onCancel: () => void;
  onConfirm: (questions: Question[]) => void;
}

/** 固定组卷选题：从题库勾选题目，默认分值取题目分值 */
export default function QuestionPicker({
  open,
  selected,
  onCancel,
  onConfirm,
}: QuestionPickerProps) {
  const [rows, setRows] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState<Key[]>(selected);

  useEffect(() => {
    if (!open) return;
    // 弹窗打开时同步外部已选集合，属于受控回填
    // oxlint-disable-next-line react/set-state-in-effect
    setChecked(selected);
    let cancelled = false;
    setLoading(true);
    questionApi
      .listQuestions({ pageNum: 1, pageSize: 100, bankId: 1 })
      .then((data) => {
        if (!cancelled) setRows(data.list ?? []);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selected]);

  return (
    <Modal
      title="选择题目（固定组卷）"
      open={open}
      width={860}
      onCancel={onCancel}
      onOk={() => onConfirm(rows.filter((row) => checked.includes(row.id)))}
      okText={`确定（已选 ${checked.length} 题）`}
      destroyOnHidden
    >
      <Table<Question>
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={rows}
        pagination={false}
        scroll={{ y: 420 }}
        rowSelection={{
          selectedRowKeys: checked,
          onChange: (keys) => setChecked(keys),
        }}
        columns={[
          {
            title: "题干",
            dataIndex: "stem",
            render: (value: string) => (
              <Typography.Text ellipsis={{ tooltip: value }} style={{ maxWidth: 460 }}>
                {value}
              </Typography.Text>
            ),
          },
          {
            title: "题型",
            dataIndex: "type",
            width: 100,
            render: (value: string) => <Tag>{TYPE_LABEL[value] ?? value}</Tag>,
          },
          { title: "分值", dataIndex: "score", width: 80 },
        ]}
      />
    </Modal>
  );
}
