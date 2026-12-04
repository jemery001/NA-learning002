package com.narwal.learn.task.service;

import com.narwal.learn.common.port.CoursePublishPort;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;

/** 学习项目发布 → 生成一个「仅内容学习」任务并下发，复用任务的对象展开与去重逻辑 */
@Component
public class CoursePublishPortImpl implements CoursePublishPort {

    private final TaskService taskService;

    public CoursePublishPortImpl(TaskService taskService) {
        this.taskService = taskService;
    }

    @Override
    public int publishToLearners(Long courseId, String projectName, LocalDateTime deadlineAt, List<Target> targets) {
        if (targets == null || targets.isEmpty()) {
            return 0;
        }
        List<TaskService.TargetDto> targetDtos = targets.stream()
                .map(target -> new TaskService.TargetDto(target.type(), target.id()))
                .toList();
        var task = taskService.create(new TaskService.CreateTaskCommand(
                projectName,
                null,
                "STUDY",
                courseId,
                null,
                100,
                "AND",
                null,
                deadlineAt,
                0,
                targetDtos));
        var result = taskService.publish(task.getId());
        return (int) result.totalCount();
    }

    @Override
    public ScopeChange updateScope(Long courseId, Long taskId, String projectName, LocalDateTime deadlineAt,
                                   List<Target> targets) {
        List<TaskService.TargetDto> targetDtos = targets.stream()
                .map(target -> new TaskService.TargetDto(target.type(), target.id()))
                .toList();
        var result = taskService.updateScope(taskId, courseId, projectName, deadlineAt, targetDtos);
        return new ScopeChange(result.added(), result.removed(), result.total());
    }
}
