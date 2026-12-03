package com.narwal.learn.sys.controller;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.sys.entity.SysDict;
import com.narwal.learn.sys.mapper.SysDictMapper;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

/** 字典管理（FR-SYS-03）：学习类型、业务线、标签分类等可配置。 */
@RestController
@RequestMapping("/api/v1/sys/dicts")
public class DictController {

    private final SysDictMapper dictMapper;

    public DictController(SysDictMapper dictMapper) {
        this.dictMapper = dictMapper;
    }

    @GetMapping
    public Result<List<SysDict>> list(@RequestParam(required = false) String dictType) {
        return Result.ok(dictMapper.selectList(Wrappers.<SysDict>lambdaQuery()
                .eq(dictType != null, SysDict::getDictType, dictType)
                .eq(SysDict::getEnabled, 1)
                .orderByAsc(SysDict::getDictType, SysDict::getSortNo)));
    }

    @PostMapping
    @RequirePerm("sys:manage")
    public Result<SysDict> create(@RequestBody SysDict dict) {
        dict.setId(null);
        dict.setEnabled(dict.getEnabled() == null ? 1 : dict.getEnabled());
        dict.setSortNo(dict.getSortNo() == null ? 0 : dict.getSortNo());
        dict.setCreatedAt(LocalDateTime.now());
        dictMapper.insert(dict);
        return Result.ok(dict);
    }

    @PutMapping("/{id}")
    @RequirePerm("sys:manage")
    public Result<Void> update(@PathVariable Long id, @RequestBody SysDict dict) {
        dict.setId(id);
        dictMapper.updateById(dict);
        return Result.ok();
    }

    @DeleteMapping("/{id}")
    @RequirePerm("sys:manage")
    public Result<Void> delete(@PathVariable Long id) {
        dictMapper.deleteById(id);
        return Result.ok();
    }
}
